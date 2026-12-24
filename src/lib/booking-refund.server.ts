/** Booking refunds. No path aliases, so Node's test runner can import the webhook code. */
import { createStripeClient, type StripeEnv } from "./stripe.server.ts";

/**
 * Refund a prepaid booking. The payment was passed on to the shop, so reverse_transfer
 * takes it back from the shop; without it the refund comes out of the platform's balance.
 * Stripe keeps its fee on a refund, so the shop bears it unless returnProcessingFee.
 * A booking is refunded once, so its id makes a repeated request harmless.
 */
export async function refundBookingPayment(refund: {
  env: StripeEnv;
  bookingId: string;
  paymentIntentId: string;
  amountCents: number;
  returnProcessingFee?: boolean;
}): Promise<void> {
  await createStripeClient(refund.env).refunds.create(
    {
      payment_intent: refund.paymentIntentId,
      amount: refund.amountCents,
      reverse_transfer: true,
      ...(refund.returnProcessingFee ? { refund_application_fee: true } : {}),
    },
    { idempotencyKey: `booking-refund-${refund.bookingId}` },
  );
}
