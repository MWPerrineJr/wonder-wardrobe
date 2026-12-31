/** The tip a client chooses on their own phone (spec R38). Nothing is chosen for them. */

export const TIP_PERCENTS = [15, 20, 25] as const;

/** The most the database accepts as a tip. */
export const MAX_TIP_CENTS = 1_000_000;

/** Stripe takes no card payment smaller than this. */
export const MIN_PHONE_PAYMENT_CENTS = 50;

/** What a percentage is taken of: services and products after the discount, before sales tax. */
export function tipBaseCents(sale: { subtotal_cents: number; discount_cents: number }): number {
  return sale.subtotal_cents - sale.discount_cents;
}

export function tipForPercent(baseCents: number, percent: number): number {
  return Math.round((baseCents * percent) / 100);
}
