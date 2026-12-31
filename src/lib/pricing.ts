// One price: each barber who works for the shop and takes bookings (spec R12). Booth renters
// have their own shop and pay for themselves, so they are never on this shop's team.
import type { BillingCycle } from "./legal.ts";
import { money } from "./money.ts";

/** The prices' lookup keys in Stripe. */
export const PLAN_PRICE_IDS = ["analytics_monthly", "analytics_yearly"] as const;
export type PlanPriceId = (typeof PLAN_PRICE_IDS)[number];

type Price = { priceId: PlanPriceId; cents: number; term: "month" | "year" };

/** What one barber costs. Must match Stripe, which charges these amounts times the barbers. */
const PRICES: Record<BillingCycle, Price> = {
  monthly: { priceId: "analytics_monthly", cents: 12_000, term: "month" },
  yearly: { priceId: "analytics_yearly", cents: 100_000, term: "year" },
};

const MONTHS_PER_YEAR = 12;

export const priceIdForCycle = (cycle: BillingCycle): PlanPriceId => PRICES[cycle].priceId;

export function cycleForPriceId(priceId: string | null): BillingCycle | null {
  if (priceId === PRICES.monthly.priceId) return "monthly";
  if (priceId === PRICES.yearly.priceId) return "yearly";
  return null;
}

/** How many barbers a shop pays for: the ones taking bookings, and never fewer than one. */
export const billedBarbers = (takingBookings: number): number => Math.max(1, takingBookings);

export const barbersLabel = (barbers: number): string =>
  barbers === 1 ? "1 barber" : `${barbers} barbers`;

/** The whole plan's price as the owner reads it: "$360 / month". */
export function planPriceLabel(cycle: BillingCycle, barbers: number): string {
  const { cents, term } = PRICES[cycle];
  return `${money(cents * barbers)} / ${term}`;
}

/** What each barber saves the shop by paying yearly. */
export const YEARLY_SAVINGS = money(PRICES.monthly.cents * MONTHS_PER_YEAR - PRICES.yearly.cents);
