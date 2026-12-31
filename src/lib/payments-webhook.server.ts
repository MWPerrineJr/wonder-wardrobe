import type { StripeEnv } from "./stripe.server.ts";
import { refundBookingPayment } from "./booking-refund.server.ts";
import { enqueueCalendarSync } from "./booking-calendar-outbox.ts";
import { LATE_PAYMENT_REASON } from "./cancellation.ts";
import { configuredPaymentsEnv, missingModeSettings, PaymentsConfigError } from "./payments-env.ts";
import { acceptsPaymentsMode, shopKindError } from "./payments-mode.ts";
import {
  endExpiredPhonePayment,
  loadPhonePayment,
  PhonePaymentMismatch,
  refundUnsoldPayment,
  settlePhonePayment,
} from "./phone-payment-stripe.server.ts";
import { shouldRecordTrialEvent, trialEventForPlanState } from "./trial-events.ts";
import {
  assertBookingPaymentMatches,
  canReleaseBookingHold,
  checkoutMetadata,
  httpStatusForWebhookError,
  ledgerDecision,
  ownerPlanState,
  parseStripeEnv,
  paymentIntentId,
  sanitizeWebhookError,
  shouldApplySubscriptionEvent,
  shouldCaptureBookingPayment,
  shouldReleaseBookingHold,
  WebhookError,
  type BookingLike,
  type CheckoutSessionLike,
} from "./payments-webhook.logic.ts";

type BookingStatus =
  import("@/integrations/supabase/types").Database["public"]["Enums"]["booking_status"];
type Admin = Awaited<typeof import("@/integrations/supabase/client.server")>["supabaseAdmin"];

export type StripeEvent = {
  id: string;
  type: string;
  created: number;
  data: { object: Record<string, unknown> };
};

function isoFromUnix(seconds: number | null | undefined): string | null {
  return seconds ? new Date(seconds * 1000).toISOString() : null;
}

function requireOk(result: { error: { message: string } | null }, message: string) {
  if (result.error) throw new WebhookError(result.error.message || message, "retryable");
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

/**
 * R28: an event in the deployment's own mode applies only to real shops, and a
 * test event (sandbox on a live deployment) only to test shops. Any other event
 * is recorded as ignored and changes nothing.
 */
function assertEventShopKind(isTestShop: boolean, testEvent: boolean) {
  if (shopKindError(isTestShop, testEvent)) {
    throw new WebhookError(
      testEvent ? "Sandbox event for a real shop" : "Live event for a test shop",
      "permanent",
    );
  }
}

async function requireEventShop(admin: Admin, shopId: string, testEvent: boolean) {
  const result = await admin.from("shops").select("is_test").eq("id", shopId).maybeSingle();
  if (result.error) throw new WebhookError(result.error.message, "retryable");
  assertEventShopKind(result.data?.is_test === true, testEvent);
}

async function finishEvent(
  admin: Admin,
  eventId: string,
  status: "completed" | "failed" | "ignored",
  lastError?: string | null,
) {
  const result = await admin
    .from("stripe_webhook_events")
    .update({
      status,
      last_error: lastError ?? null,
      processed_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("stripe_event_id", eventId)
    .select("stripe_event_id");
  requireOk(result, "Could not finalize webhook event");
  if (!result.data?.length)
    throw new WebhookError("Webhook event row missing on finalize", "retryable");
}

async function claimEvent(
  admin: Admin,
  event: StripeEvent,
  env: StripeEnv,
): Promise<"skip" | "process"> {
  const { data: existing, error } = await admin
    .from("stripe_webhook_events")
    .select("stripe_event_id, status, updated_at, attempts")
    .eq("stripe_event_id", event.id)
    .maybeSingle();
  if (error) throw new WebhookError(error.message, "retryable");

  const decision = ledgerDecision(
    existing
      ? {
          stripe_event_id: existing.stripe_event_id,
          status: existing.status as "processing" | "completed" | "failed" | "ignored",
          updated_at: existing.updated_at,
        }
      : null,
    Date.now(),
  );
  if (decision === "skip") return "skip";
  if (decision === "busy") {
    throw new WebhookError("Event is already being processed", "retryable", true);
  }

  if (!existing) {
    const inserted = await admin.from("stripe_webhook_events").insert({
      stripe_event_id: event.id,
      environment: env,
      event_type: event.type,
      stripe_created_at: isoFromUnix(event.created) ?? new Date().toISOString(),
      status: "processing",
      attempts: 1,
    });
    if (inserted.error) {
      if (inserted.error.code === "23505") {
        throw new WebhookError("Event is already being processed", "retryable", true);
      }
      throw new WebhookError(inserted.error.message, "retryable");
    }
    return "process";
  }

  const nextAttempts = (existing.attempts ?? 1) + 1;
  const updated = await admin
    .from("stripe_webhook_events")
    .update({
      status: "processing",
      attempts: nextAttempts,
      last_error: null,
      updated_at: new Date().toISOString(),
    })
    .eq("stripe_event_id", event.id)
    .select("stripe_event_id");
  requireOk(updated, "Could not claim webhook event");
  if (!updated.data?.length) {
    throw new WebhookError("Could not claim webhook event", "retryable", true);
  }
  return "process";
}

async function loadBooking(admin: Admin, bookingId: string): Promise<BookingLike> {
  const result = await admin
    .from("bookings")
    .select(
      "id, shop_id, payment_status, status, stripe_checkout_session_id, amount_due_cents, payment_environment, processing_fee_cents",
    )
    .eq("id", bookingId)
    .maybeSingle();
  if (result.error) throw new WebhookError(result.error.message, "retryable");
  if (!result.data) throw new WebhookError("Booking not found for checkout metadata", "permanent");
  return result.data as BookingLike;
}

/** Postgres code for a rule our own triggers enforce, such as "that time is taken". */
const RULE_REFUSED = "P0001";

const SETTLED_PAYMENTS = new Set(["refunded", "partially_refunded", "refund_failed"]);

async function markBookingPaid(
  admin: Admin,
  env: StripeEnv,
  eventType: string,
  session: CheckoutSessionLike,
  testEvent: boolean,
) {
  if (!shouldCaptureBookingPayment(eventType, session)) return;
  const meta = checkoutMetadata(session);
  if (!meta.bookingId) {
    throw new WebhookError("Checkout is missing booking_id metadata", "permanent");
  }

  const booking = await loadBooking(admin, meta.bookingId);
  assertBookingPaymentMatches(env, session, booking);
  await requireEventShop(admin, booking.shop_id, testEvent);
  if (SETTLED_PAYMENTS.has(booking.payment_status)) return;
  if (booking.status === "cancelled") {
    // Already paid for, then cancelled with nothing to refund: the late fee was all of it.
    if (booking.payment_status === "paid") return;
    await refundLatePayment(admin, env, booking, session);
    return;
  }

  const result = await admin
    .from("bookings")
    .update({
      payment_status: "paid",
      paid_at: new Date().toISOString(),
      amount_paid_cents: typeof session.amount_total === "number" ? session.amount_total : 0,
      stripe_payment_intent_id: paymentIntentId(session),
      status: "confirmed",
      hold_expires_at: null,
    })
    .eq("id", booking.id)
    .eq("shop_id", booking.shop_id)
    .eq("stripe_checkout_session_id", session.id as string)
    // Cancelled since we read it: match nothing, so Stripe's retry refunds the payment.
    .eq("status", booking.status as BookingStatus)
    .select("id");
  if (result.error?.code === RULE_REFUSED) {
    await refundLatePayment(admin, env, booking, session);
    return;
  }
  requireOk(result, "Booking paid update failed");
  if (!result.data?.length)
    throw new WebhookError("Booking paid update matched zero rows", "retryable");
  await enqueueCalendarSync(admin, booking.id);
}

/**
 * The customer paid, but the booking is gone: it was cancelled, or its hold ran out and
 * someone else has the time. Give all the money back. If any step fails, Stripe sends the
 * event again; the refund itself only happens once per booking.
 */
async function refundLatePayment(
  admin: Admin,
  env: StripeEnv,
  booking: BookingLike,
  session: CheckoutSessionLike,
) {
  const paymentIntent = paymentIntentId(session);
  const amountCents = typeof session.amount_total === "number" ? session.amount_total : 0;
  if (!paymentIntent || amountCents <= 0) {
    throw new WebhookError("Late payment has nothing to refund", "permanent");
  }
  await refundBookingPayment({
    env,
    bookingId: booking.id,
    paymentIntentId: paymentIntent,
    amountCents,
    // The shop never got this sale. Payments begun before the fee existed have none.
    returnProcessingFee: (booking.processing_fee_cents ?? 0) > 0,
  });

  const now = new Date().toISOString();
  const result = await admin
    .from("bookings")
    .update({
      status: "cancelled",
      payment_status: "refunded",
      paid_at: now,
      refunded_at: now,
      amount_paid_cents: amountCents,
      refunded_cents: amountCents,
      processing_fee_cents: 0,
      stripe_payment_intent_id: paymentIntent,
      hold_expires_at: null,
      cancelled_at: now,
      cancellation_reason: LATE_PAYMENT_REASON,
    })
    .eq("id", booking.id)
    .select("id");
  requireOk(result, "Late payment refund could not be recorded");
}

async function releaseBooking(
  admin: Admin,
  env: StripeEnv,
  eventType: string,
  session: CheckoutSessionLike,
  testEvent: boolean,
) {
  if (!shouldReleaseBookingHold(eventType)) return;
  const meta = checkoutMetadata(session);
  if (!meta.bookingId) {
    throw new WebhookError("Checkout is missing booking_id metadata", "permanent");
  }

  const booking = await loadBooking(admin, meta.bookingId);
  assertBookingPaymentMatches(env, session, booking);
  await requireEventShop(admin, booking.shop_id, testEvent);
  if (!canReleaseBookingHold(booking)) return;

  const result = await admin
    .from("bookings")
    .update({ payment_status: "failed", status: "cancelled", hold_expires_at: null })
    .eq("id", booking.id)
    .eq("shop_id", booking.shop_id)
    .eq("stripe_checkout_session_id", session.id as string)
    .eq("payment_status", "awaiting_payment")
    .eq("status", "pending")
    .select("id");
  requireOk(result, "Booking release failed");
}

/** Pay by phone (spec R38). The owner's screen asks Stripe too, so either can be first. */
async function applyPhonePayment(
  admin: Admin,
  env: StripeEnv,
  eventType: string,
  session: CheckoutSessionLike,
  phonePaymentId: string,
  testEvent: boolean,
) {
  const payment = await loadPhonePayment(admin, phonePaymentId);
  if (!payment) throw new WebhookError("Phone payment not found", "permanent");
  if (payment.environment !== env) {
    throw new WebhookError("Payment environment does not match the phone payment", "permanent");
  }
  await requireEventShop(admin, payment.shop_id, testEvent);
  const pageId = String(session.id);
  if (shouldReleaseBookingHold(eventType)) {
    await endExpiredPhonePayment(admin, payment, pageId);
    return;
  }
  if (!shouldCaptureBookingPayment(eventType, session)) return;

  const paymentId = paymentIntentId(session);
  if (!paymentId || typeof session.amount_total !== "number" || session.currency !== "usd") {
    throw new WebhookError("Phone payment event has no payment in dollars", "permanent");
  }
  try {
    const paidCents = session.amount_total;
    await settlePhonePayment(admin, payment, { id: pageId, paymentId, paidCents });
  } catch (error) {
    if (error instanceof PhonePaymentMismatch) throw new WebhookError(error.message, "permanent");
    throw error;
  }
  const settled = await loadPhonePayment(admin, phonePaymentId);
  if (settled) await refundUnsoldPayment(admin, settled);
}

/** Keeps the owner-signup registry in step with billing. Never blocks the webhook. */
async function syncOwnerSignup(
  admin: Admin,
  shopId: string,
  patch: {
    plan_state: string;
    trial_started_at?: string | null;
    trial_ends_at?: string | null;
    stripe_subscription_id?: string | null;
  },
) {
  try {
    const previous = await admin
      .from("owner_signups")
      .select("plan_state, owner_id")
      .eq("shop_id", shopId)
      .maybeSingle();

    const { error } = await admin
      .from("owner_signups")
      .update({
        ...patch,
        trial_source: "stripe",
        last_synced_at: new Date().toISOString(),
      })
      .eq("shop_id", shopId);
    if (error) console.error("owner_signups sync failed", error.message);

    // Trial history — one row per real state change, never on webhook replays.
    if (shouldRecordTrialEvent(previous.data?.plan_state, patch.plan_state)) {
      const event = trialEventForPlanState(patch.plan_state);
      if (event) {
        const { error: eventError } = await admin.from("owner_trial_events").insert({
          shop_id: shopId,
          owner_id: previous.data?.owner_id ?? null,
          event,
          plan_state: patch.plan_state,
          source: "stripe",
        });
        if (eventError) console.error("owner_trial_events insert failed", eventError.message);
      }
    }
  } catch (err) {
    console.error("owner_signups sync failed", err);
  }
}

async function upsertSubscription(
  admin: Admin,
  env: StripeEnv,
  eventCreated: number,
  subscription: Record<string, unknown>,
  testEvent: boolean,
) {
  const metadata = asRecord(subscription.metadata);
  const shopId = typeof metadata.shop_id === "string" ? metadata.shop_id : null;
  if (!shopId) {
    throw new WebhookError("Subscription is missing shop_id metadata", "permanent");
  }

  const shop = await admin.from("shops").select("id, is_test").eq("id", shopId).maybeSingle();
  if (shop.error) throw new WebhookError(shop.error.message, "retryable");
  if (!shop.data) throw new WebhookError("Subscription shop_id does not match a shop", "permanent");
  assertEventShopKind(shop.data.is_test === true, testEvent);

  const existing = await admin
    .from("subscriptions")
    .select("id, last_stripe_event_at, stripe_customer_id")
    .eq("shop_id", shopId)
    .eq("environment", env)
    .maybeSingle();
  if (existing.error) throw new WebhookError(existing.error.message, "retryable");
  if (!shouldApplySubscriptionEvent(eventCreated, existing.data)) return;

  if (
    existing.data?.stripe_customer_id &&
    typeof subscription.customer === "string" &&
    existing.data.stripe_customer_id !== subscription.customer
  ) {
    throw new WebhookError(
      "Subscription customer does not match the shop billing row",
      "permanent",
    );
  }

  const items = asRecord(subscription.items);
  const itemList = Array.isArray(items.data) ? items.data : [];
  const item = asRecord(itemList[0]);
  const price = asRecord(item.price);
  const priceId =
    (typeof price.lookup_key === "string" && price.lookup_key) ||
    (typeof asRecord(price.metadata).lovable_external_id === "string" &&
      (asRecord(price.metadata).lovable_external_id as string)) ||
    (typeof price.id === "string" ? price.id : null);
  const periodEnd =
    (typeof item.current_period_end === "number" ? item.current_period_end : null) ??
    (typeof subscription.current_period_end === "number" ? subscription.current_period_end : null);

  const payload = {
    shop_id: shopId,
    environment: env,
    stripe_customer_id: String(subscription.customer ?? ""),
    stripe_subscription_id: String(subscription.id ?? ""),
    plan: "analytics",
    status: String(subscription.status ?? "incomplete"),
    price_id: priceId,
    current_period_end: isoFromUnix(periodEnd),
    cancel_at_period_end: Boolean(subscription.cancel_at_period_end),
    last_stripe_event_at: isoFromUnix(eventCreated),
    updated_at: new Date().toISOString(),
  };

  const result = await admin
    .from("subscriptions")
    .upsert(payload, { onConflict: "shop_id,environment" })
    .select("id");
  requireOk(result, "Subscription upsert failed");
  if (!result.data?.length)
    throw new WebhookError("Subscription upsert matched zero rows", "retryable");

  await syncOwnerSignup(admin, shopId, {
    plan_state: ownerPlanState(payload.status),
    trial_started_at: isoFromUnix(
      typeof subscription.trial_start === "number" ? subscription.trial_start : null,
    ),
    trial_ends_at: isoFromUnix(
      typeof subscription.trial_end === "number" ? subscription.trial_end : null,
    ),
    stripe_subscription_id: payload.stripe_subscription_id || null,
  });

  if (typeof item.quantity === "number") await matchPlanTo(admin, shopId, item.quantity);
}

/** The team can change during checkout, or the plan in Stripe's own pages. */
async function matchPlanTo(admin: Admin, shopId: string, barbersOnPlan: number) {
  const { countBilledBarbers } = await import("./shop-barbers.server.ts");
  const { matchPlanAfterChange } = await import("./plan-barbers.server.ts");
  const team = await countBilledBarbers(admin, shopId);
  if (team !== barbersOnPlan) await matchPlanAfterChange(admin, shopId);
}

async function markCanceled(
  admin: Admin,
  env: StripeEnv,
  eventCreated: number,
  subscription: Record<string, unknown>,
  testEvent: boolean,
) {
  const subId = typeof subscription.id === "string" ? subscription.id : null;
  if (!subId) throw new WebhookError("Subscription id missing", "permanent");

  const existing = await admin
    .from("subscriptions")
    .select("id, last_stripe_event_at, status, shop_id")
    .eq("stripe_subscription_id", subId)
    .eq("environment", env)
    .maybeSingle();
  if (existing.error) throw new WebhookError(existing.error.message, "retryable");
  if (!existing.data) return;
  await requireEventShop(admin, existing.data.shop_id, testEvent);
  if (!shouldApplySubscriptionEvent(eventCreated, existing.data)) return;

  const result = await admin
    .from("subscriptions")
    .update({
      status: "canceled",
      last_stripe_event_at: isoFromUnix(eventCreated),
      updated_at: new Date().toISOString(),
    })
    .eq("id", existing.data.id)
    .select("id");
  requireOk(result, "Subscription cancel update failed");
  if (!result.data?.length)
    throw new WebhookError("Subscription cancel matched zero rows", "retryable");

  await syncOwnerSignup(admin, existing.data.shop_id, { plan_state: "canceled" });
}

async function syncPayoutAccount(
  admin: Admin,
  env: StripeEnv,
  account: Record<string, unknown>,
  testEvent: boolean,
) {
  const accountId = typeof account.id === "string" ? account.id : null;
  if (!accountId) throw new WebhookError("Connected account id missing", "permanent");

  const payoutAccount = await admin
    .from("shop_payout_accounts")
    .select("shop_id")
    .eq("stripe_account_id", accountId)
    .eq("environment", env)
    .maybeSingle();
  if (payoutAccount.error) throw new WebhookError(payoutAccount.error.message, "retryable");
  if (!payoutAccount.data) return;
  await requireEventShop(admin, payoutAccount.data.shop_id, testEvent);

  const result = await admin
    .from("shop_payout_accounts")
    .update({
      charges_enabled: Boolean(account.charges_enabled),
      payouts_enabled: Boolean(account.payouts_enabled),
      details_submitted: Boolean(account.details_submitted),
      updated_at: new Date().toISOString(),
    })
    .eq("stripe_account_id", accountId)
    .eq("environment", env)
    .select("id");
  requireOk(result, "Payout account sync failed");
}

async function dispatch(admin: Admin, env: StripeEnv, testEvent: boolean, event: StripeEvent) {
  const object = asRecord(event.data.object);
  const { phonePaymentId } = checkoutMetadata(object);
  if (phonePaymentId && event.type.startsWith("checkout.session.")) {
    await applyPhonePayment(admin, env, event.type, object, phonePaymentId, testEvent);
    return;
  }
  switch (event.type) {
    case "customer.subscription.created":
    case "customer.subscription.updated":
      await upsertSubscription(admin, env, event.created, object, testEvent);
      return;
    case "customer.subscription.deleted":
      await markCanceled(admin, env, event.created, object, testEvent);
      return;
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded":
      await markBookingPaid(admin, env, event.type, object, testEvent);
      return;
    case "checkout.session.expired":
    case "checkout.session.async_payment_failed":
      await releaseBooking(admin, env, event.type, object, testEvent);
      return;
    case "account.updated":
      await syncPayoutAccount(admin, env, object, testEvent);
      return;
    default:
      return;
  }
}

export async function handlePaymentsWebhook(
  request: Request,
  verify: (req: Request, env: StripeEnv) => Promise<StripeEvent>,
  admin?: Admin,
  deploymentEnv?: StripeEnv,
  settings: Record<string, string | undefined> = process.env,
): Promise<Response> {
  let env: StripeEnv;
  try {
    env = parseStripeEnv(new URL(request.url).searchParams.get("env"));
  } catch (error) {
    return new Response(error instanceof Error ? error.message : "Invalid env", { status: 400 });
  }

  let configured: StripeEnv;
  try {
    configured = deploymentEnv ?? configuredPaymentsEnv(settings);
  } catch (error) {
    const message =
      error instanceof PaymentsConfigError
        ? error.message
        : error instanceof Error
          ? error.message
          : "Payments are not configured";
    return new Response(message, { status: 503 });
  }
  if (!acceptsPaymentsMode(env, configured)) {
    return new Response(`Webhook env=${env} does not match PAYMENTS_ENV=${configured}`, {
      status: 400,
    });
  }
  // A sandbox event on a live deployment: it comes from the preview (R28).
  const testEvent = env !== configured;
  const missing = testEvent ? missingModeSettings(env, settings) : [];
  if (missing.length > 0) {
    return new Response(`Payments aren't set up for ${env} mode: ${missing[0]} is missing`, {
      status: 503,
    });
  }

  let event: StripeEvent;
  try {
    event = await verify(request, env);
  } catch (error) {
    console.error("[payments-webhook] signature", sanitizeWebhookError(error));
    return new Response("Invalid signature", { status: 400 });
  }

  const supabaseAdmin =
    admin ?? (await import("@/integrations/supabase/client.server")).supabaseAdmin;

  try {
    const claim = await claimEvent(supabaseAdmin, event, env);
    if (claim === "skip") return Response.json({ received: true, duplicate: true });

    await dispatch(supabaseAdmin, env, testEvent, event);
    await finishEvent(supabaseAdmin, event.id, "completed");
    return Response.json({ received: true });
  } catch (error) {
    const sanitized = sanitizeWebhookError(error);
    console.error("[payments-webhook]", sanitized);
    const webhookError = error instanceof WebhookError ? error : null;
    if (!webhookError?.skipFinalize) {
      try {
        await finishEvent(
          supabaseAdmin,
          event.id,
          webhookError?.kind === "permanent" ? "ignored" : "failed",
          sanitized,
        );
      } catch (finishError) {
        console.error("[payments-webhook] finalize", sanitizeWebhookError(finishError));
      }
    }
    if (webhookError?.kind === "permanent") return Response.json({ received: true, ignored: true });
    return new Response("Webhook error", { status: httpStatusForWebhookError(error) });
  }
}

export { parseStripeEnv };
