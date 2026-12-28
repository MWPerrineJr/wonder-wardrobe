/** What a shop made in a month (spec R33). A record for the owner, not tax advice. */
import type { DayTotals } from "./day-totals.ts";

/** A month's money, added up by the same rules as a day's. */
type MoneyTotals = Pick<
  DayTotals,
  "receivedCents" | "taxCents" | "tipsCents" | "processingFeesCents"
>;

export type MonthTotals = MoneyTotals & {
  expensesCents: number;
  profitCents: number;
  profitPlusTipsCents: number;
};

/**
 * Sales tax isn't income: the shop owes it. Tips stay out of profit because they belong to
 * whoever earned them, which in a one-person shop is the owner, so both figures are given.
 */
export function monthTotals(
  money: MoneyTotals,
  expenses: readonly { amount_cents: number }[],
): MonthTotals {
  const { receivedCents, taxCents, tipsCents, processingFeesCents } = money;
  const expensesCents = expenses.reduce((total, expense) => total + expense.amount_cents, 0);
  const profitCents = receivedCents - taxCents - tipsCents - processingFeesCents - expensesCents;
  return {
    receivedCents,
    taxCents,
    tipsCents,
    processingFeesCents,
    expensesCents,
    profitCents,
    profitPlusTipsCents: profitCents + tipsCents,
  };
}
