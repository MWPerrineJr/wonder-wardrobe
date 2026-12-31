// One price for every shop, which has one barber (spec R12).
import type { BillingCycle } from "./legal.ts";
import { money } from "./money.ts";

/** The prices' lookup keys in Stripe. */
export const PLAN_PRICE_IDS = ["analytics_monthly", "analytics_yearly"] as const;
export type PlanPriceId = (typeof PLAN_PRICE_IDS)[number];

type Price = { priceId: PlanPriceId; cents: number; term: "month" | "year" };

/** Must match the prices in Stripe. */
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

/** The price as the owner reads it: "$120 / month". */
export function planPriceLabel(cycle: BillingCycle): string {
  const { cents, term } = PRICES[cycle];
  return `${money(cents)} / ${term}`;
}

/** What a shop saves by paying yearly. */
export const YEARLY_SAVINGS = money(PRICES.monthly.cents * MONTHS_PER_YEAR - PRICES.yearly.cents);
