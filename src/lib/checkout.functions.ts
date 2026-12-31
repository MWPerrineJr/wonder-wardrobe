import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { CompleteSaleInput } from "@/lib/checkout.schemas";
import {
  loadCheckoutBooking,
  loadSaleSettings,
  loadTeamAndServices,
  requireCheckoutShop,
  type CheckoutBooking,
} from "@/lib/checkout.server";
import { dbError } from "@/lib/db-error";
import type { PaymentLinks } from "@/lib/payment-links";
import { loadPaymentLinks } from "@/lib/payment-links.server";
import { currentPaymentsMode } from "@/lib/payments-request.server";
import { onlinePaymentAccount } from "@/lib/online-payments.server";
import { stopPayingByPhone } from "@/lib/phone-payments.server";
import { priceTicket } from "@/lib/sale-ticket.server";
import { isPaidInCash, paymentsMatch, type SaleSettings } from "@/lib/sale-totals";

export type CheckoutContext = {
  settings: SaleSettings;
  services: { id: string; name: string; price_cents: number }[];
  providers: { id: string; display_name: string; is_active: boolean }[];
  booking: CheckoutBooking | null;
  paymentLinks: PaymentLinks;
  /** Payouts are connected and today's processing fee is accepted (R29). */
  canPayByPhone: boolean;
};

/** What the ticket needs: prices, team, tax and the appointment. */
export const getCheckout = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ shopId: z.string().uuid(), bookingId: z.string().uuid().nullable() }).parse(input),
  )
  .handler(async ({ data, context }): Promise<CheckoutContext> => {
    const { supabase, userId } = context;
    await requireCheckoutShop(supabase, userId, data.shopId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [settings, team, booking, paymentLinks, payoutAccount] = await Promise.all([
      loadSaleSettings(supabase, data.shopId),
      loadTeamAndServices(supabase, data.shopId),
      data.bookingId ? loadCheckoutBooking(supabase, data.shopId, data.bookingId) : null,
      loadPaymentLinks(supabase, data.shopId),
      onlinePaymentAccount(supabaseAdmin, data.shopId, currentPaymentsMode()),
    ]);
    return { settings, ...team, booking, paymentLinks, canPayByPhone: payoutAccount !== null };
  });

/** Works the ticket out again from the server's own prices, then saves it in one step. */
export const completeSale = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => CompleteSaleInput.parse(input))
  .handler(async ({ data, context }): Promise<{ saleId: string }> => {
    const { supabase, userId } = context;
    await requireCheckoutShop(supabase, userId, data.shopId);
    const { sale, items } = await priceTicket(supabase, {
      ...data,
      paidInCash: isPaidInCash(data.payments),
    });
    if (!paymentsMatch(data.payments, sale.due_cents)) {
      throw new Error("The payments don't add up to the amount to pay.");
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // The code on the owner's screen, or on another device, must not take this money again.
    await stopPayingByPhone(supabaseAdmin, data);
    const { data: saleId, error } = await supabaseAdmin.rpc("record_sale", {
      p_shop_id: data.shopId,
      p_request_id: data.requestId,
      p_booking_id: data.bookingId ?? undefined,
      p_sale: sale,
      p_items: items,
      p_payments: data.payments.map((p) => ({ method: p.method, amount_cents: p.amountCents })),
    });
    if (error) throw dbError(error, "checkout");
    return { saleId };
  });
