/**
 * What Stripe says about payments by phone, and what follows from it (spec R38). Service role only.
 * No path aliases, so Node's test runner can import the webhook, which uses this.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type Stripe from "stripe";

import type { Database } from "@/integrations/supabase/types";
import type { StripeEnv } from "./payments-env.ts";
import { createStripeClient, getStripeErrorMessage } from "./stripe.server.ts";

type Admin = SupabaseClient<Database>;
export type PhonePayment = Database["public"]["Tables"]["phone_payments"]["Row"];

/** Postgres code for a rule our own functions enforce. A retry can't fix it. */
const RULE_REFUSED = "P0001";
/** The client can open another page while one is being closed, but not for ever. */
const MAX_CLOSE_ATTEMPTS = 3;

/** The report and the saved payment disagree, so nothing was saved. */
export class PhonePaymentMismatch extends Error {}

type PaidPage = { id: string; paymentId: string; paidCents: number };

const stripeFor = (payment: PhonePayment) => createStripeClient(payment.environment as StripeEnv);

export async function loadPhonePayment(admin: Admin, id: string): Promise<PhonePayment | null> {
  const { data, error } = await admin.from("phone_payments").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(`read phone payment: ${error.message}`);
  return data;
}

async function reload(admin: Admin, payment: PhonePayment): Promise<PhonePayment> {
  const current = await loadPhonePayment(admin, payment.id);
  if (!current) throw new Error("Payment not found");
  return current;
}

/** Turns money that arrived into the sale, once. If it can't be one, it's owed back: refund it next. */
export async function settlePhonePayment(
  admin: Admin,
  payment: PhonePayment,
  page: PaidPage,
): Promise<void> {
  const { error } = await admin.rpc("settle_phone_payment", {
    p_id: payment.id,
    p_checkout_id: page.id,
    p_payment_id: page.paymentId,
    p_paid_cents: page.paidCents,
  });
  if (error?.code === RULE_REFUSED) throw new PhonePaymentMismatch(error.message);
  if (error) throw new Error(`settle phone payment: ${error.message}`);
}

/** The payment as it is now. Asks Stripe, so a late or lost message doesn't matter. */
export async function refreshPhonePayment(
  admin: Admin,
  payment: PhonePayment,
): Promise<PhonePayment> {
  if (payment.status !== "waiting") return tryRefundingUnsold(admin, payment);

  const page = payment.processor_checkout_id ? await readPage(payment) : null;
  const paid = page && paidPage(page);
  if (paid) await settlePhonePayment(admin, payment, paid);
  else if (hasExpired(payment) && page?.status !== "open") await markCancelled(admin, payment);
  return tryRefundingUnsold(admin, await reload(admin, payment));
}

/**
 * Stops a wait. Stripe's page is closed first, so nobody pays for a cancelled ticket; if it was
 * already paid, the sale is saved instead. Throws when Stripe can't be asked, and nothing changes.
 */
export async function endPhonePayment(admin: Admin, payment: PhonePayment): Promise<PhonePayment> {
  let current = payment;
  for (let attempt = 0; attempt < MAX_CLOSE_ATTEMPTS; attempt += 1) {
    const paid = await closePhonePage(current);
    if (paid) await settlePhonePayment(admin, current, paid);
    // False when the client opened another page meanwhile: that one is closed next.
    else await markCancelled(admin, current);
    current = await reload(admin, current);
    if (current.status !== "waiting") return tryRefundingUnsold(admin, current);
  }
  throw new Error("Your client is paying right now. Wait a moment, then check again.");
}

/** Closes the page if there is one. Returns what was paid on it if the client got there first. */
export async function closePhonePage(payment: PhonePayment): Promise<PaidPage | null> {
  if (!payment.processor_checkout_id) return null;
  try {
    await stripeFor(payment).checkout.sessions.expire(payment.processor_checkout_id);
    return null;
  } catch (refused) {
    const page = await readPage(payment);
    const paid = paidPage(page);
    if (!paid && page.status !== "expired") throw refused;
    return paid;
  }
}

/** Only while the page is the one just looked at, so a page opened meanwhile isn't forgotten. */
async function markCancelled(admin: Admin, payment: PhonePayment): Promise<void> {
  const change = admin
    .from("phone_payments")
    .update({ status: "cancelled" })
    .eq("id", payment.id)
    .eq("status", "waiting");
  const { error } = await (payment.processor_checkout_id
    ? change.eq("processor_checkout_id", payment.processor_checkout_id)
    : change.is("processor_checkout_id", null));
  if (error) throw new Error(`cancel phone payment: ${error.message}`);
}

/** A closed page isn't the end of a wait: the client may be changing the tip. Its time is. */
export async function endExpiredPhonePayment(admin: Admin, payment: PhonePayment, pageId: string) {
  if (payment.processor_checkout_id !== pageId || !hasExpired(payment)) return;
  await markCancelled(admin, payment);
}

export const hasExpired = (payment: PhonePayment): boolean =>
  Date.parse(payment.expires_at) <= Date.now();

function readPage(payment: PhonePayment): Promise<Stripe.Checkout.Session> {
  return stripeFor(payment).checkout.sessions.retrieve(payment.processor_checkout_id!);
}

function paidPage(page: Stripe.Checkout.Session): PaidPage | null {
  if (page.payment_status !== "paid") return null;
  const paymentId =
    typeof page.payment_intent === "string" ? page.payment_intent : page.payment_intent?.id;
  if (!paymentId || page.amount_total === null) return null;
  return { id: page.id, paymentId, paidCents: page.amount_total };
}

type WaitsFor = { shopId?: string; bookingId?: string | null; requestId?: string };

/** Ends every wait for an appointment, a ticket or a whole shop, and says how each ended. */
export async function endPhoneWaits(admin: Admin, waitsFor: WaitsFor): Promise<PhonePayment[]> {
  const { shopId, bookingId, requestId } = waitsFor;
  const ticket = [
    ...(bookingId ? [`booking_id.eq.${bookingId}`] : []),
    ...(requestId ? [`request_id.eq.${requestId}`] : []),
  ];
  if (!shopId && ticket.length === 0) return [];
  let waits = admin.from("phone_payments").select("*").eq("status", "waiting");
  if (shopId) waits = waits.eq("shop_id", shopId);
  if (ticket.length > 0) waits = waits.or(ticket.join(","));
  const { data, error } = await waits;
  if (error) throw new Error(`read phone payments: ${error.message}`);

  const ended: PhonePayment[] = [];
  for (const payment of data) ended.push(await endPhonePayment(admin, payment));
  return ended;
}

/** If Stripe refuses, it stays owed: the Sales tab says so, and Stripe's message comes again. */
async function tryRefundingUnsold(admin: Admin, payment: PhonePayment): Promise<PhonePayment> {
  if (payment.status !== "refund_due") return payment;
  try {
    await refundUnsoldPayment(admin, payment);
  } catch (e) {
    console.error("[phone-payments] refund not sent", payment.id, getStripeErrorMessage(e));
  }
  return reload(admin, payment);
}

/** The shop never got this sale, so the client gets everything back and the shop its fee. */
export async function refundUnsoldPayment(admin: Admin, payment: PhonePayment): Promise<void> {
  if (payment.status !== "refund_due") return;
  await refundOnce(payment, {
    key: `phone-payment-${payment.id}`,
    amountCents: payment.amount_cents + payment.tip_cents,
    returnProcessingFee: true,
  });
  const { error } = await admin
    .from("phone_payments")
    .update({
      status: "refunded",
      refunded_at: new Date().toISOString(),
      processing_fee_cents: 0,
    })
    .eq("id", payment.id)
    .eq("status", "refund_due");
  if (error) throw new Error(`save phone refund: ${error.message}`);
}

/** Sends what a void or refund owes to the client's card. Does nothing when none is owed. */
export async function sendPhoneRefund(admin: Admin, correctionId: string): Promise<void> {
  const { data: owed, error } = await admin
    .from("phone_refunds")
    .select("sale_id, amount_cents, sent_at, payment:phone_payments(*)")
    .eq("sale_id", correctionId)
    .maybeSingle();
  if (error) throw new Error(`read phone refund: ${error.message}`);
  if (!owed || owed.sent_at) return;

  // The processing fee stays ours, as with online bookings (R29).
  const refundId = await refundOnce(owed.payment, {
    key: `phone-refund-${owed.sale_id}`,
    amountCents: owed.amount_cents,
    returnProcessingFee: false,
  });
  const saved = await admin
    .from("phone_refunds")
    .update({ processor_refund_id: refundId, sent_at: new Date().toISOString() })
    .eq("sale_id", owed.sale_id);
  if (saved.error) throw new Error(`save phone refund: ${saved.error.message}`);
}

/** Long enough for two requests at once to share a key, short enough for "Try again" to work. */
const REPEAT_KEY_MS = 10_000;

/** Stripe gives the same key the same answer for a day, a refusal too, so a later try needs its own. */
export function refundRepeatKey(key: string, failedBefore: number, now: number): string {
  return `${key}-${failedBefore}-${Math.floor(now / REPEAT_KEY_MS)}`;
}

/**
 * A refund can have worked without us hearing, so an earlier one is looked for first. The repeat
 * key covers two requests at the same moment.
 */
async function refundOnce(
  payment: PhonePayment,
  refund: { key: string; amountCents: number; returnProcessingFee: boolean },
): Promise<string> {
  const { refunds } = stripeFor(payment);
  const paymentIntent = payment.processor_payment_id!;
  const earlier = await refunds.list({ payment_intent: paymentIntent, limit: 100 });
  const attempts = earlier.data.filter((r) => r.metadata?.refund_key === refund.key);
  const done = attempts.find((r) => !hasFailed(r));
  if (done) return done.id;

  const made = await refunds.create(
    {
      payment_intent: paymentIntent,
      amount: refund.amountCents,
      reverse_transfer: true,
      ...(refund.returnProcessingFee ? { refund_application_fee: true } : {}),
      metadata: { refund_key: refund.key },
    },
    { idempotencyKey: refundRepeatKey(refund.key, attempts.length, Date.now()) },
  );
  if (hasFailed(made)) throw new Error("Stripe couldn't refund this payment.");
  return made.id;
}

const hasFailed = (refund: Stripe.Refund): boolean =>
  refund.status === "failed" || refund.status === "canceled";

export type PhoneMoneyOwed = { count: number; cents: number };

async function loadOwed(admin: Admin, shopId: string) {
  const [refunds, unsold] = await Promise.all([
    admin
      .from("phone_refunds")
      .select("sale_id, amount_cents, payment:phone_payments!inner(shop_id)")
      .eq("payment.shop_id", shopId)
      .is("sent_at", null),
    admin.from("phone_payments").select("*").eq("shop_id", shopId).eq("status", "refund_due"),
  ]);
  if (refunds.error) throw new Error(`read phone refunds: ${refunds.error.message}`);
  if (unsold.error) throw new Error(`read phone payments: ${unsold.error.message}`);
  return { refunds: refunds.data, unsold: unsold.data };
}

/** Money clients are still owed because Stripe hasn't taken the refund yet. */
export async function phoneMoneyOwed(admin: Admin, shopId: string): Promise<PhoneMoneyOwed> {
  const { refunds, unsold } = await loadOwed(admin, shopId);
  const amounts = [
    ...refunds.map((r) => r.amount_cents),
    ...unsold.map((p) => p.amount_cents + p.tip_cents),
  ];
  return { count: amounts.length, cents: amounts.reduce((total, cents) => total + cents, 0) };
}

/** Tries each unfinished refund, and returns what went wrong with the first that failed. */
export async function sendOwedPhoneMoney(admin: Admin, shopId: string): Promise<string | null> {
  const { refunds, unsold } = await loadOwed(admin, shopId);
  let problem: string | null = null;
  for (const send of [
    ...refunds.map((r) => () => sendPhoneRefund(admin, r.sale_id)),
    ...unsold.map((p) => () => refundUnsoldPayment(admin, p)),
  ]) {
    try {
      await send();
    } catch (e) {
      console.error("[phone-payments] refund not sent", shopId, getStripeErrorMessage(e));
      problem ??= getStripeErrorMessage(e);
    }
  }
  return problem;
}
