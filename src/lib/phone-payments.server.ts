import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";
import { paymentWindow } from "@/lib/booking-hold";
import { isCheckedOut } from "@/lib/checked-out";
import { dbError } from "@/lib/db-error";
import { onlinePaymentAccount } from "@/lib/online-payments.server";
import type { StripeEnv } from "@/lib/payments-env";
import {
  closePhonePage,
  endPhoneWaits,
  hasExpired,
  loadPhonePayment,
  refreshPhonePayment,
  settlePhonePayment,
  type PhonePayment,
} from "@/lib/phone-payment-stripe.server";
import { currentRequestOrigin } from "@/lib/payments-request.server";
import { processingFeeCents } from "@/lib/processing-fee";
import { resolveAppReturnUrl, withSearchParams } from "@/lib/return-url";
import { createStripeClient, getStripeErrorMessage } from "@/lib/stripe.server";

type Client = SupabaseClient<Database>;

const CHECKOUT_STATUSES = ["pending", "confirmed", "completed"];
/** Postgres code for a second row where only one is allowed. */
const ALREADY_THERE = "23505";

/** Shorter than Stripe allows makes no difference: it keeps a page open for half an hour. */
const nextExpiry = () => paymentWindow(new Date(), 0).checkoutExpiresAt;

/** Ends the ticket's phone payment before the money is taken another way. */
export async function stopPayingByPhone(
  admin: Client,
  ticket: { shopId: string; bookingId: string | null; requestId: string },
): Promise<void> {
  const { shopId, bookingId, requestId } = ticket;
  const ended = await endPhoneWaits(admin, { shopId, bookingId, requestId });
  if (ended.some((payment) => payment.status === "paid")) {
    throw new Error("Your client already paid by phone. Check today's sales.");
  }
}

/** As the database will when the money arrives, but before the client pays. */
export async function requireOpenBooking(admin: Client, bookingId: string): Promise<void> {
  const { data, error } = await admin
    .from("bookings")
    .select("status, payment_status, sales(kind)")
    .eq("id", bookingId)
    .single();
  if (error) throw dbError(error, "phone-payments");
  if (isCheckedOut(data.sales)) throw new Error("This appointment is already checked out.");
  if (!CHECKOUT_STATUSES.includes(data.status) || data.payment_status === "awaiting_payment") {
    throw new Error("This appointment can't be checked out.");
  }
}

type NewPhonePayment = Pick<
  Database["public"]["Tables"]["phone_payments"]["Insert"],
  "shop_id" | "booking_id" | "request_id" | "amount_cents" | "sale" | "items"
> & { environment: StripeEnv };

export async function savePhonePayment(admin: Client, payment: NewPhonePayment) {
  const { data, error } = await admin
    .from("phone_payments")
    .insert({
      ...payment,
      processor: "stripe",
      expires_at: new Date(nextExpiry() * 1000).toISOString(),
    })
    .select("id, token, amount_cents")
    .single();
  if (error?.code === ALREADY_THERE) {
    throw new Error("This was already saved. Check today's sales.");
  }
  if (error) throw dbError(error, "phone-payments");
  return data;
}

/** The client's own page, on the address the owner is using when it's one of ours (R27). */
export function payUrl(token: string): string {
  return resolveAppReturnUrl(`/pay/${token}`, { requestOrigin: currentRequestOrigin() });
}

/**
 * Opens Stripe's page for the ticket and the tip, and returns its address. Null when there's
 * nothing left to pay: the client's page then shows how it ended.
 */
export async function openPage(
  admin: Client,
  payment: PhonePayment,
  shopName: string,
  tipCents: number,
): Promise<string | null> {
  if (payment.status !== "waiting" || hasExpired(payment)) {
    await refreshPhonePayment(admin, payment);
    return null;
  }
  const env = payment.environment as StripeEnv;
  const payoutAccount = await onlinePaymentAccount(admin, payment.shop_id, env);
  if (!payoutAccount) {
    throw new Error(
      "This shop can't take payment here right now. Ask them for another way to pay.",
    );
  }
  // Back from Stripe's page with another tip: only one page can be open.
  const paid = await closePhonePage(payment);
  if (paid) {
    await settlePhonePayment(admin, payment, paid);
    return null;
  }

  const page = await createPage(payment, { payoutAccount, shopName, tipCents });
  const attached = await attachPage(admin, payment, page, tipCents);
  if (attached) return page.url;
  await createStripeClient(env).checkout.sessions.expire(page.id);
  throw new Error("This payment just changed. Refresh the page.");
}

async function createPage(
  payment: PhonePayment,
  {
    payoutAccount,
    shopName,
    tipCents,
  }: Record<"payoutAccount" | "shopName", string> & {
    tipCents: number;
  },
) {
  const line = (name: string, cents: number) => ({
    quantity: 1,
    price_data: { currency: "usd", unit_amount: cents, product_data: { name } },
  });
  const metadata = { phone_payment_id: payment.id, shop_id: payment.shop_id };
  const back = payUrl(payment.token);
  try {
    return await createStripeClient(payment.environment as StripeEnv).checkout.sessions.create({
      mode: "payment",
      // Includes Apple Pay and Google Pay, and leaves out ways to pay that take days to arrive.
      payment_method_types: ["card"],
      expires_at: nextExpiry(),
      line_items: [
        line(`Your visit — ${shopName}`, payment.amount_cents),
        ...(tipCents > 0 ? [line("Tip", tipCents)] : []),
      ],
      payment_intent_data: {
        transfer_data: { destination: payoutAccount },
        application_fee_amount: processingFeeCents(payment.amount_cents + tipCents),
        metadata,
      },
      metadata,
      success_url: withSearchParams(back, { paid: "1" }),
      cancel_url: back,
    });
  } catch (e) {
    console.error("[phone-payments] page not opened", payment.id, getStripeErrorMessage(e));
    throw new Error("The payment page didn't open. Try again, or ask for another way to pay.");
  }
}

/** False when the owner cancelled, or another page was opened, since the payment was read. */
async function attachPage(
  admin: Client,
  payment: PhonePayment,
  page: { id: string; expires_at: number },
  tipCents: number,
): Promise<boolean> {
  const change = admin
    .from("phone_payments")
    .update({
      processor_checkout_id: page.id,
      tip_cents: tipCents,
      processing_fee_cents: processingFeeCents(payment.amount_cents + tipCents),
      expires_at: new Date(page.expires_at * 1000).toISOString(),
    })
    .eq("id", payment.id)
    .eq("status", "waiting");
  const { data, error } = await (
    payment.processor_checkout_id
      ? change.eq("processor_checkout_id", payment.processor_checkout_id)
      : change.is("processor_checkout_id", null)
  ).select("id");
  if (error) throw dbError(error, "phone-payments");
  return data.length > 0;
}

/** The payment, when it's this shop's. */
export async function requireShopPayment(
  admin: Client,
  shopId: string,
  paymentId: string,
): Promise<PhonePayment> {
  const payment = await loadPhonePayment(admin, paymentId);
  if (payment?.shop_id !== shopId) throw new Error("Payment not found");
  return payment;
}
