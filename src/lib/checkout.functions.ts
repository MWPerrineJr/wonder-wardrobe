import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { CompleteSaleInput, type CheckoutLine } from "@/lib/checkout.schemas";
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
import {
  isPaidInCash,
  paymentsMatch,
  saleTotals,
  type SaleSettings,
  type TicketLine,
} from "@/lib/sale-totals";

export type CheckoutContext = {
  settings: SaleSettings;
  services: { id: string; name: string; price_cents: number }[];
  providers: { id: string; display_name: string; is_active: boolean }[];
  booking: CheckoutBooking | null;
  paymentLinks: PaymentLinks;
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
    const [settings, team, booking, paymentLinks] = await Promise.all([
      loadSaleSettings(supabase, data.shopId),
      loadTeamAndServices(supabase, data.shopId),
      data.bookingId ? loadCheckoutBooking(supabase, data.shopId, data.bookingId) : null,
      loadPaymentLinks(supabase, data.shopId),
    ]);
    return { settings, ...team, booking, paymentLinks };
  });

/** Works the ticket out again from the server's own prices, then saves it in one step. */
export const completeSale = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => CompleteSaleInput.parse(input))
  .handler(async ({ data, context }): Promise<{ saleId: string }> => {
    const { supabase, userId } = context;
    await requireCheckoutShop(supabase, userId, data.shopId);
    const [settings, team, booking] = await Promise.all([
      loadSaleSettings(supabase, data.shopId),
      loadTeamAndServices(supabase, data.shopId),
      data.bookingId ? loadCheckoutBooking(supabase, data.shopId, data.bookingId) : null,
    ]);

    const lines = pricedLines(data.lines, team.services, booking);
    const totals = saleTotals(
      {
        lines,
        discountCents: data.discountCents,
        tipCents: data.tipCents,
        depositCents: booking?.depositCents ?? 0,
        paidInCash: isPaidInCash(data.payments),
      },
      settings,
    );
    if (totals.dueCents < 0) {
      throw new Error("The online deposit is more than the total. Lower the discount.");
    }
    if (totals.dueCents !== data.expectedDueCents) {
      throw new Error("A price or setting just changed. Check the new total and try again.");
    }
    if (!paymentsMatch(data.payments, totals.dueCents)) {
      throw new Error("The payments don't add up to the amount to pay.");
    }

    const providerNames = new Map(team.providers.map((p) => [p.id, p.display_name]));
    const providerName = (id: string | null) => {
      if (id === null) return null;
      const name = providerNames.get(id);
      if (!name) throw new Error("Selected provider does not belong to this shop");
      return name;
    };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: saleId, error } = await supabaseAdmin.rpc("record_sale", {
      p_shop_id: data.shopId,
      p_request_id: data.requestId,
      p_booking_id: data.bookingId ?? undefined,
      p_sale: {
        subtotal_cents: totals.subtotalCents,
        discount_cents: totals.discountCents,
        cash_discount_cents: totals.cashDiscountCents,
        tax_cents: totals.taxCents,
        tax_rate_thousandths: settings.taxRateThousandths,
        tip_cents: totals.tipCents,
        tip_provider_id: data.tipProviderId,
        tip_provider_name: providerName(data.tipProviderId),
        total_cents: totals.totalCents,
        deposit_cents: totals.depositCents,
        due_cents: totals.dueCents,
      },
      p_items: lines.map((line, i) => ({
        kind: line.kind,
        name: line.name,
        provider_id: data.lines[i].providerId,
        provider_name: providerName(data.lines[i].providerId),
        unit_price_cents: line.unitPriceCents,
        quantity: line.quantity,
        discount_cents: totals.lines[i].discountCents,
        tax_cents: totals.lines[i].taxCents,
        total_cents: totals.lines[i].totalCents,
      })),
      p_payments: data.payments.map((p) => ({ method: p.method, amount_cents: p.amountCents })),
    });
    if (error) throw dbError(error, "checkout");
    return { saleId };
  });

/** The booked service keeps the price the client booked at, even if the menu changed. */
function pricedLines(
  lines: readonly CheckoutLine[],
  services: CheckoutContext["services"],
  booking: CheckoutBooking | null,
): (TicketLine & { name: string })[] {
  if (lines.filter((line) => line.type === "booked").length > 1) {
    throw new Error("The booked service can only be on the ticket once.");
  }
  return lines.map((line) => {
    if (line.type === "product") {
      const { name, unitPriceCents, quantity } = line;
      return { kind: "product", name, unitPriceCents, quantity };
    }
    if (line.type === "booked") {
      if (!booking) throw new Error("Appointment not found");
      const { serviceName: name, priceCents: unitPriceCents } = booking;
      return { kind: "service", name, unitPriceCents, quantity: 1 };
    }
    const service = services.find((s) => s.id === line.serviceId);
    if (!service) throw new Error("That service isn't on your menu any more.");
    return {
      kind: "service",
      name: service.name,
      unitPriceCents: service.price_cents,
      quantity: line.quantity,
    };
  });
}
