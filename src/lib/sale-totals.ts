/**
 * What a client owes at checkout (spec R31). The browser uses it to show the ticket and
 * the server to decide what is saved, so the two can't disagree. Money is whole cents.
 */

export type LineKind = "service" | "product";
export type TicketLine = { kind: LineKind; unitPriceCents: number; quantity: number };

/** Set by the owner. A rate is in thousandths of a percent, so 8.875% fits: 8875. */
export type SaleSettings = {
  taxRateThousandths: number;
  taxServices: boolean;
  taxProducts: boolean;
  cashDiscountBasisPoints: number;
};

export type Ticket = {
  lines: readonly TicketLine[];
  /** The owner's own discount, before any cash discount. */
  discountCents: number;
  tipCents: number;
  /** Already paid online, and still kept. */
  depositCents: number;
  paidInCash: boolean;
};

/** A line's share of the discounts and tax, so it can be refunded by itself. */
export type LineTotals = { discountCents: number; taxCents: number; totalCents: number };

export type SaleTotals = {
  subtotalCents: number;
  discountCents: number;
  cashDiscountCents: number;
  taxCents: number;
  tipCents: number;
  totalCents: number;
  depositCents: number;
  /** Less than zero when the deposit is more than the total; the server refuses that. */
  dueCents: number;
  lines: LineTotals[];
};

/** What an owner can say a sale was paid with. */
export const PAYMENT_METHODS = [
  "cash",
  "own_card",
  "cash_app",
  "venmo",
  "paypal",
  "square",
  "other",
] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
/** How a saved sale was paid. Only the database can say "phone", once the money has arrived. */
export type SaleMethod = PaymentMethod | "phone";
export type SalePayment = { method: PaymentMethod; amountCents: number };

const THOUSANDTHS_PER_WHOLE = 100_000;
const BASIS_POINTS_PER_WHOLE = 10_000;

export function saleTotals(ticket: Ticket, settings: SaleSettings): SaleTotals {
  const { discountCents, tipCents, depositCents } = ticket;
  const prices = ticket.lines.map((line) => line.unitPriceCents * line.quantity);
  const subtotalCents = sum(prices);
  if (discountCents > subtotalCents) {
    throw new Error("The discount is more than the services and products.");
  }

  const cashDiscountCents = cashDiscount(ticket, subtotalCents, settings);
  const discounts = splitCents(discountCents + cashDiscountCents, prices);
  const taxable = ticket.lines.map((line, i) =>
    isTaxed(line.kind, settings) ? prices[i] - discounts[i] : 0,
  );
  const taxCents = Math.round((sum(taxable) * settings.taxRateThousandths) / THOUSANDTHS_PER_WHOLE);
  const taxes = splitCents(taxCents, taxable);

  const totalCents = subtotalCents - discountCents - cashDiscountCents + taxCents + tipCents;
  return {
    subtotalCents,
    discountCents,
    cashDiscountCents,
    taxCents,
    tipCents,
    totalCents,
    depositCents,
    dueCents: totalCents - depositCents,
    lines: prices.map((price, i) => ({
      discountCents: discounts[i],
      taxCents: taxes[i],
      totalCents: price - discounts[i] + taxes[i],
    })),
  };
}

/** Off the services and products still to pay for, never off tax or tip. */
function cashDiscount(ticket: Ticket, subtotalCents: number, settings: SaleSettings): number {
  if (!ticket.paidInCash) return 0;
  const base = Math.max(0, subtotalCents - ticket.discountCents - ticket.depositCents);
  return Math.round((base * settings.cashDiscountBasisPoints) / BASIS_POINTS_PER_WHOLE);
}

function isTaxed(kind: LineKind, settings: SaleSettings): boolean {
  return kind === "service" ? settings.taxServices : settings.taxProducts;
}

/** Shares an amount by weight without losing a cent: spare cents go to the largest remainders. */
export function splitCents(amountCents: number, weights: readonly number[]): number[] {
  const totalWeight = sum(weights);
  if (totalWeight === 0) return weights.map(() => 0);
  const exact = weights.map((weight) => (amountCents * weight) / totalWeight);
  const shares = exact.map(Math.floor);
  const spare = amountCents - sum(shares);
  const byRemainder = exact
    .map((value, i) => ({ i, remainder: value - shares[i] }))
    .sort((a, b) => b.remainder - a.remainder || a.i - b.i);
  for (const { i } of byRemainder.slice(0, spare)) shares[i] += 1;
  return shares;
}

export function paymentsMatch(payments: readonly SalePayment[], dueCents: number): boolean {
  return sum(payments.map((payment) => payment.amountCents)) === dueCents;
}

export function isPaidInCash(payments: readonly SalePayment[]): boolean {
  return payments.length > 0 && payments.every((payment) => payment.method === "cash");
}

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}
