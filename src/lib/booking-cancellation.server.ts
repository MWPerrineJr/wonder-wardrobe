import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";
import { refundBookingPayment } from "@/lib/booking-refund.server";
import {
  DEFAULT_CANCELLATION_POLICY,
  refundForCancellation,
  type RefundOutcome,
} from "@/lib/cancellation";
import { dbError } from "@/lib/db-error";
import { endPhoneWaits } from "@/lib/phone-payment-stripe.server";
import { storedPaymentMode, type StripeEnv } from "@/lib/payments-env";
import { createStripeClient, getStripeErrorMessage } from "@/lib/stripe.server";
import { removeBookingFromCalendar } from "@/server/googleCalendar.server";

type Admin = SupabaseClient<Database>;
type BookingChanges = Database["public"]["Tables"]["bookings"]["Update"];

export type CancellationResult = {
  id: string;
  status: string;
  refundCents: number;
  feeCents: number;
  refundError: string | null;
};

const CANCELLED_COLUMNS = `id, status, starts_at, payment_status, amount_paid_cents,
  stripe_payment_intent_id, stripe_checkout_session_id, payment_environment,
  provider_id, google_event_id, shop:shops(cancel_free_hours, late_cancel_fee_percent)`;

/**
 * Cancel a booking and settle its payment and calendar event. Service role only: the
 * caller must already have checked that this customer or shop may cancel it.
 *
 * A customer gets back what the shop's policy allows. When the shop cancels, the
 * customer gets everything back.
 */
export async function cancelBooking(
  admin: Admin,
  bookingId: string,
  cancelledBy: "customer" | "shop",
): Promise<CancellationResult> {
  // First: if the client has just paid by phone, the sale is saved and the database refuses this.
  await endPhoneWaits(admin, { bookingId });
  const booking = await markCancelled(admin, bookingId, cancelledBy);
  await removeBookingFromCalendar(booking.provider_id, booking.google_event_id);

  const result = { id: booking.id, status: booking.status };
  if (booking.payment_status === "awaiting_payment") await closeCheckout(booking);
  if (booking.payment_status !== "paid") {
    return { ...result, refundCents: 0, feeCents: 0, refundError: null };
  }

  const { refundCents, feeCents } = refundOwed(booking, cancelledBy);
  if (refundCents <= 0) return { ...result, refundCents: 0, feeCents, refundError: null };

  const refundError = await tryRefund(booking, refundCents);
  const refunded = refundError ? 0 : refundCents;
  await saveRefund(admin, booking.id, {
    refunded_cents: refunded,
    refunded_at: refundError ? null : new Date().toISOString(),
    payment_status: refundError
      ? "refund_failed"
      : feeCents > 0
        ? "partially_refunded"
        : "refunded",
  });
  return { ...result, refundCents: refunded, feeCents, refundError };
}

/**
 * Cancels in one statement and reads the payment back from the same row, so two
 * cancellations can't both refund, and a payment that lands meanwhile isn't missed.
 */
async function markCancelled(admin: Admin, bookingId: string, cancelledBy: "customer" | "shop") {
  const now = new Date().toISOString();
  const cancellation = admin
    .from("bookings")
    .update({ status: "cancelled", cancelled_at: now })
    .eq("id", bookingId);
  const allowed =
    cancelledBy === "customer"
      ? cancellation.in("status", ["pending", "confirmed"]).gt("starts_at", now)
      : cancellation.neq("status", "cancelled");
  const { data, error } = await allowed.select(CANCELLED_COLUMNS).maybeSingle();
  if (error) throw dbError(error, "booking-cancellation");
  if (!data) throw new Error("This appointment can no longer be cancelled");
  return data;
}

type CancelledBooking = Awaited<ReturnType<typeof markCancelled>>;

function refundOwed(booking: CancelledBooking, cancelledBy: "customer" | "shop"): RefundOutcome {
  if (cancelledBy === "shop") {
    return { refundCents: booking.amount_paid_cents, feeCents: 0, free: true };
  }
  return refundForCancellation(booking.amount_paid_cents, booking.starts_at, {
    ...DEFAULT_CANCELLATION_POLICY,
    freeHours: booking.shop.cancel_free_hours,
    lateFeePercent: booking.shop.late_cancel_fee_percent,
  });
}

/** Returns what went wrong, or null once Stripe has accepted the refund. */
async function tryRefund(booking: CancelledBooking, amountCents: number): Promise<string | null> {
  if (!booking.stripe_payment_intent_id) return "No payment on file to refund";
  try {
    await refundBookingPayment({
      env: chargedEnv(booking),
      bookingId: booking.id,
      paymentIntentId: booking.stripe_payment_intent_id,
      amountCents,
    });
    return null;
  } catch (e) {
    console.error("[booking-cancellation] refund failed", booking.id, e);
    return getStripeErrorMessage(e);
  }
}

async function saveRefund(admin: Admin, bookingId: string, changes: BookingChanges) {
  const { error } = await admin.from("bookings").update(changes).eq("id", bookingId);
  // The money has already moved, so report the cancellation as done and leave a trace.
  if (error) console.error("[booking-cancellation] refund not recorded", bookingId, error);
}

/** So nobody pays for a cancelled booking. If this fails, the webhook refunds a payment. */
async function closeCheckout(booking: CancelledBooking): Promise<void> {
  if (!booking.stripe_checkout_session_id) return;
  try {
    await createStripeClient(chargedEnv(booking)).checkout.sessions.expire(
      booking.stripe_checkout_session_id,
    );
  } catch (e) {
    console.error("[booking-cancellation] checkout not closed", booking.id, e);
  }
}

/** The Stripe mode the booking was charged in (R28); a test booking is refunded in sandbox. */
function chargedEnv(booking: CancelledBooking): StripeEnv {
  return storedPaymentMode(booking.payment_environment as StripeEnv | null);
}
