/**
 * Pay by phone (spec R38). The owner starts, watches and cancels; the client, who has no account,
 * is let in by the secret token in their link and can only see the ticket, choose a tip and pay.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { TicketInput } from "@/lib/checkout.schemas";
import { requireCheckoutShop } from "@/lib/checkout.server";
import { dbError } from "@/lib/db-error";
import { formatMoney } from "@/lib/money";
import { onlinePaymentAccount } from "@/lib/online-payments.server";
import { requireOwnedShop } from "@/lib/owned-shop.server";
import { currentPaymentsMode, requireShopKind, shopShownHere } from "@/lib/payments-request.server";
import {
  endPhonePayment,
  hasExpired,
  refreshPhonePayment,
  type PhonePayment,
} from "@/lib/phone-payment-stripe.server";
import {
  openPage,
  payUrl,
  requireOpenBooking,
  requireShopPayment,
  savePhonePayment,
  stopPayingByPhone,
} from "@/lib/phone-payments.server";
import { MAX_TIP_CENTS, MIN_PHONE_PAYMENT_CENTS, tipBaseCents } from "@/lib/phone-tips";
import { priceTicket } from "@/lib/sale-ticket.server";

type PaymentStatus = "waiting" | "paid" | "cancelled" | "refund_due" | "refunded";

export type StartedPhonePayment = { id: string; url: string; amountCents: number };

export type PhonePaymentState = {
  status: PaymentStatus;
  amountCents: number;
  tipCents: number;
  /** Why money that arrived couldn't become a sale. */
  refundReason: string | null;
};

/** Saves the ticket as it is, and gives the address for the client's code. */
export const startPhonePayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => TicketInput.parse(input))
  .handler(async ({ data, context }): Promise<StartedPhonePayment> => {
    const { supabase, userId } = context;
    await requireCheckoutShop(supabase, userId, data.shopId);
    const { sale, items } = await priceTicket(supabase, {
      ...data,
      tipCents: 0,
      paidInCash: false,
    });
    if (sale.due_cents < MIN_PHONE_PAYMENT_CENTS) {
      throw new Error(`Pay by phone starts at ${formatMoney(MIN_PHONE_PAYMENT_CENTS)}.`);
    }
    const environment = currentPaymentsMode();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (!(await onlinePaymentAccount(supabaseAdmin, data.shopId, environment))) {
      throw new Error(
        "To take payment by phone, connect payouts and accept the processing fee on the Payments tab.",
      );
    }
    // Also after a lost answer, or from another device: only the newest code works.
    await stopPayingByPhone(supabaseAdmin, data);
    if (data.bookingId) await requireOpenBooking(supabaseAdmin, data.bookingId);

    const saved = await savePhonePayment(supabaseAdmin, {
      shop_id: data.shopId,
      booking_id: data.bookingId,
      request_id: data.requestId,
      environment,
      amount_cents: sale.due_cents,
      sale,
      items,
    });
    return { id: saved.id, url: payUrl(saved.token), amountCents: saved.amount_cents };
  });

const ShopPaymentInput = z.object({ shopId: z.string().uuid(), paymentId: z.string().uuid() });

/** The owner's screen asks this every few seconds while the client pays. */
export const checkPhonePayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => ShopPaymentInput.parse(input))
  .handler(async ({ data, context }): Promise<PhonePaymentState> => {
    // Not requireCheckoutShop: a shop that goes offline can still finish a payment it started.
    await requireOwnedShop(context.supabase, context.userId, data.shopId);
    await requireShopKind(data.shopId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const payment = await requireShopPayment(supabaseAdmin, data.shopId, data.paymentId);
    return stateOf(await refreshPhonePayment(supabaseAdmin, payment));
  });

export const cancelPhonePayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => ShopPaymentInput.parse(input))
  .handler(async ({ data, context }): Promise<PhonePaymentState> => {
    await requireOwnedShop(context.supabase, context.userId, data.shopId);
    await requireShopKind(data.shopId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const payment = await requireShopPayment(supabaseAdmin, data.shopId, data.paymentId);
    if (payment.status !== "waiting") return stateOf(payment);
    return stateOf(await endPhonePayment(supabaseAdmin, payment));
  });

function stateOf(payment: PhonePayment): PhonePaymentState {
  return {
    status: payment.status as PaymentStatus,
    amountCents: payment.amount_cents,
    tipCents: payment.tip_cents,
    refundReason: payment.refund_reason,
  };
}

export type PhoneTicket = {
  status: PaymentStatus;
  shopName: string;
  items: { name: string; quantity: number; cents: number }[];
  discountCents: number;
  taxCents: number;
  depositCents: number;
  amountCents: number;
  tipCents: number;
  /** What a tip's percentage is taken of. */
  tipBaseCents: number;
};

const SavedSale = z.object({
  subtotal_cents: z.number(),
  discount_cents: z.number(),
  tax_cents: z.number(),
  deposit_cents: z.number(),
});
const SavedItems = z.array(
  z.object({ name: z.string(), quantity: z.number(), unit_price_cents: z.number() }),
);

/** What the client's page shows: never who the client or their provider is. Null for a bad link. */
export const getPhoneTicket = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => z.object({ token: z.string().uuid() }).parse(input))
  .handler(async ({ data }): Promise<PhoneTicket | null> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const found = await paymentByToken(data.token);
    if (!found) return null;
    const payment = await refreshPhonePayment(supabaseAdmin, found.payment);
    const sale = SavedSale.parse(payment.sale);
    return {
      status: hasEnded(payment) ? "cancelled" : (payment.status as PaymentStatus),
      shopName: found.shopName,
      items: SavedItems.parse(payment.items).map(({ name, quantity, unit_price_cents }) => ({
        name,
        quantity,
        cents: unit_price_cents * quantity,
      })),
      discountCents: sale.discount_cents,
      taxCents: sale.tax_cents,
      depositCents: sale.deposit_cents,
      amountCents: payment.amount_cents,
      tipCents: payment.tip_cents,
      tipBaseCents: tipBaseCents(sale),
    };
  });

const hasEnded = (payment: PhonePayment) => payment.status === "waiting" && hasExpired(payment);

/** The client chose a tip and is ready to pay. The server's own amount is used, plus that tip. */
export const openPhonePaymentPage = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) =>
    z
      .object({
        token: z.string().uuid(),
        tipCents: z.number().int().nonnegative().max(MAX_TIP_CENTS),
      })
      .parse(input),
  )
  .handler(async ({ data }): Promise<{ url: string | null }> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const found = await paymentByToken(data.token);
    if (!found) throw new Error("This payment link isn't valid.");
    return { url: await openPage(supabaseAdmin, found.payment, found.shopName, data.tipCents) };
  });

async function paymentByToken(token: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin
    .from("phone_payments")
    .select("*, shop:shops(name, is_test)")
    .eq("token", token)
    .maybeSingle();
  if (error) throw dbError(error, "phone-payments");
  if (!data || !shopShownHere(data.shop.is_test)) return null;
  const { shop, ...payment } = data;
  return { payment: payment as PhonePayment, shopName: shop.name };
}
