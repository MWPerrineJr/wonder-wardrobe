/** A day's money (spec R32). Voids and refunds are negative entries, so the sums just add. */
import { PAYMENT_METHODS, type SaleMethod } from "./sale-totals.ts";

export type DayEntry = {
  kind: string;
  due_cents: number;
  tax_cents: number;
  tip_cents: number;
  tip_provider_id: string | null;
  tip_provider_name: string | null;
  items: readonly {
    kind: string;
    provider_id: string | null;
    provider_name: string | null;
    total_cents: number;
    tax_cents: number;
  }[];
  payments: readonly { method: string; amount_cents: number }[];
};

/** A booking whose online money moved, or that was cancelled, on the day (or in the month, R33). */
export type OnlineBooking = {
  paidToday: boolean;
  refundedToday: boolean;
  cancelledToday: boolean;
  amount_paid_cents: number;
  refunded_cents: number;
  processing_fee_cents: number | null;
  payment_status: string;
};

/** Our fee on one payment by phone. Its money is in the sale. */
export type PhoneFee = { paid_at: string; processing_fee_cents: number };

export type ProviderTotals = {
  name: string;
  servicesCents: number;
  productsCents: number;
  tipsCents: number;
};

export type DayTotals = {
  byMethod: Record<SaleMethod | "online", number>;
  receivedCents: number;
  taxCents: number;
  tipsCents: number;
  refundsCents: number;
  processingFeesCents: number;
  lateFeesKeptCents: number;
  byProvider: ProviderTotals[];
};

const SHOP_NAME = "Shop";

export function dayTotals(
  entries: readonly DayEntry[],
  online: readonly OnlineBooking[],
  phoneFees: readonly PhoneFee[] = [],
): DayTotals {
  const paidToday = online.filter((b) => b.paidToday);
  const onlineRefunds = sumOf(
    online.filter((b) => b.refundedToday),
    (b) => b.refunded_cents,
  );
  const payments = entries.flatMap((entry) => entry.payments);
  const paidBy = (method: SaleMethod) =>
    sumOf(
      payments.filter((p) => p.method === method),
      (p) => p.amount_cents,
    );

  const byMethod = {
    phone: paidBy("phone"),
    cash: paidBy("cash"),
    own_card: paidBy("own_card"),
    cash_app: paidBy("cash_app"),
    venmo: paidBy("venmo"),
    paypal: paidBy("paypal"),
    square: paidBy("square"),
    other: paidBy("other"),
    online: sumOf(paidToday, (b) => b.amount_paid_cents) - onlineRefunds,
  };
  return {
    byMethod,
    receivedCents:
      sumOf(PAYMENT_METHODS, (method) => byMethod[method]) + byMethod.phone + byMethod.online,
    taxCents: sumOf(entries, (e) => e.tax_cents),
    tipsCents: sumOf(entries, (e) => e.tip_cents),
    refundsCents:
      onlineRefunds -
      sumOf(
        entries.filter((e) => e.kind === "refund"),
        (e) => e.due_cents,
      ),
    processingFeesCents:
      sumOf(paidToday, (b) => b.processing_fee_cents ?? 0) +
      sumOf(phoneFees, (fee) => fee.processing_fee_cents),
    lateFeesKeptCents: sumOf(
      online.filter(keptLateFee),
      (b) => b.amount_paid_cents - b.refunded_cents,
    ),
    byProvider: providerTotals(entries),
  };
}

/** A failed refund isn't a fee: the client is still owed it. */
function keptLateFee(booking: OnlineBooking): boolean {
  return booking.cancelledToday && booking.payment_status !== "refund_failed";
}

/** What each provider sold, after discounts and before tax. Lines with no provider are the shop's. */
function providerTotals(entries: readonly DayEntry[]): ProviderTotals[] {
  const totals = new Map<string, ProviderTotals>();
  const totalsFor = (id: string | null, name: string | null) => {
    // A removed provider has no id any more, but the sale kept the name.
    const key = id ?? name ?? "";
    const found = totals.get(key) ?? {
      name: name ?? SHOP_NAME,
      servicesCents: 0,
      productsCents: 0,
      tipsCents: 0,
    };
    totals.set(key, found);
    return found;
  };
  for (const entry of entries) {
    for (const item of entry.items) {
      const provider = totalsFor(item.provider_id, item.provider_name);
      const beforeTax = item.total_cents - item.tax_cents;
      if (item.kind === "service") provider.servicesCents += beforeTax;
      else provider.productsCents += beforeTax;
    }
    if (entry.tip_cents !== 0) {
      totalsFor(entry.tip_provider_id, entry.tip_provider_name).tipsCents += entry.tip_cents;
    }
  }
  return [...totals.values()].filter((t) => t.servicesCents || t.productsCents || t.tipsCents);
}

function sumOf<T>(rows: readonly T[], amount: (row: T) => number): number {
  return rows.reduce((total, row) => total + amount(row), 0);
}
