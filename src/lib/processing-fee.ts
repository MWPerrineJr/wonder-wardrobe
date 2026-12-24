/**
 * The processing fee a shop pays on each payment taken through the app. Stripe bills
 * its fee to the platform, so the same amount comes out of the shop's payout. Every
 * place that charges it or tells an owner about it reads the rate from here.
 *
 * Raising it needs every owner to accept again (acceptanceCoversCurrentFee), and
 * POLICIES_LAST_UPDATED to move, because the Terms state it.
 */
import { formatMoney } from "./cancellation.ts";

export const PROCESSING_FEE = { basisPoints: 290, fixedCents: 30 } as const;

const BASIS_POINTS_PER_WHOLE = 10_000;

/** For example "2.9% + 30¢". */
export const PROCESSING_FEE_LABEL = `${PROCESSING_FEE.basisPoints / 100}% + ${PROCESSING_FEE.fixedCents}¢`;

/** The rate an owner agreed to, as stored in processing_fee_acceptances. */
export type FeeAcceptance = { rate_basis_points: number; fixed_cents: number };

/** Rounded up to a whole cent, so the platform is never left short by rounding. */
export function processingFeeCents(paymentCents: number): number {
  if (paymentCents <= 0) return 0;
  const percentage = Math.ceil(
    (paymentCents * PROCESSING_FEE.basisPoints) / BASIS_POINTS_PER_WHOLE,
  );
  return percentage + PROCESSING_FEE.fixedCents;
}

export function shopReceivesCents(paymentCents: number): number {
  return paymentCents - processingFeeCents(paymentCents);
}

/** False when the owner never accepted, or accepted a lower fee than today's. */
export function acceptanceCoversCurrentFee(acceptance: FeeAcceptance | null): boolean {
  if (!acceptance) return false;
  return (
    acceptance.rate_basis_points >= PROCESSING_FEE.basisPoints &&
    acceptance.fixed_cents >= PROCESSING_FEE.fixedCents
  );
}

const EXAMPLE_PAYMENT_CENTS = 5_000;
const examplePayment = formatMoney(EXAMPLE_PAYMENT_CENTS);
const examplePayout = formatMoney(shopReceivesCents(EXAMPLE_PAYMENT_CENTS));

/** What an owner is told before accepting, word for word wherever it appears. */
export const PROCESSING_FEE_TERMS = {
  title: "Payments through The Standing Chair have a processing fee.",
  cost: `${PROCESSING_FEE_LABEL} of each payment, including any tip, comes out of your payout. On a ${examplePayment} payment you receive ${examplePayout}. Your client pays ${examplePayment}, with nothing added.`,
  refunds:
    "If a payment is refunded, even because a client cancelled in time, the fee isn't returned to you.",
  choice:
    "You don't have to use it. Take cash, your own card reader, or Cash App, Venmo or PayPal instead, and we charge no processing fee. Your provider may charge its own.",
} as const;
