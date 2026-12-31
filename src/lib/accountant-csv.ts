/**
 * The file an owner gives their accountant (spec R33): all the money in and out, by date.
 * "Counts toward profit" adds up to each month's profit in the app.
 */
import { toShopDate } from "./booking-time.ts";
import { csvText, dollars, itemLabel, safeText } from "./csv.ts";
import { CATEGORY_NAMES, type ExpenseCategory } from "./expense-categories.ts";
import { METHOD_NAMES } from "./sale-labels.ts";
import type { SaleMethod } from "./sale-totals.ts";
import type { PhoneFee } from "./day-totals.ts";
import { KIND_NAMES } from "./sales-csv.ts";

export type AccountantRecords = {
  sales: readonly {
    kind: string;
    shop_date: string;
    due_cents: number;
    tax_cents: number;
    tip_cents: number;
    items: readonly { name: string; quantity: number }[];
    payments: readonly { method: string }[];
  }[];
  payments: readonly {
    amount_paid_cents: number;
    refunded_cents: number;
    processing_fee_cents: number | null;
    paid_at: string | null;
    refunded_at: string | null;
  }[];
  /** Taken from each payment by phone. The money itself is in the sales. */
  phoneFees: readonly PhoneFee[];
  expenses: readonly {
    expense_date: string;
    category: string;
    supplier: string | null;
    note: string | null;
    amount_cents: number;
  }[];
};

type Entry = {
  date: string;
  type: string;
  category?: string;
  paidTo?: string;
  details?: string;
  paidWith?: string;
  /** Less than zero is money out. */
  amountCents: number;
  taxCents?: number;
  tipCents?: number;
};

const HEADINGS = [
  "Date",
  "Type",
  "Category",
  "Paid to",
  "Details",
  "Paid with",
  "Amount",
  "Sales tax in it",
  "Tips in it",
  "Counts toward profit",
];

export function accountantCsv(
  records: AccountantRecords,
  timeZone: string,
): { csv: string; count: number } {
  const entries = [
    ...records.payments.flatMap((payment) => paymentEntries(payment, timeZone)),
    ...records.sales.map(saleEntry),
    ...records.phoneFees.map((fee) =>
      feeEntry(toShopDate(fee.paid_at, timeZone), fee.processing_fee_cents),
    ),
    ...records.expenses.map(expenseEntry),
  ].sort((a, b) => a.date.localeCompare(b.date));
  return { csv: csvText([HEADINGS, ...entries.map(cells)]), count: entries.length };
}

function saleEntry(sale: AccountantRecords["sales"][number]): Entry {
  return {
    date: sale.shop_date,
    type: KIND_NAMES[sale.kind] ?? sale.kind,
    details: sale.items.map(itemLabel).join("; "),
    paidWith: sale.payments.map((p) => METHOD_NAMES[p.method as SaleMethod]).join(" + "),
    amountCents: sale.due_cents,
    taxCents: sale.tax_cents,
    tipCents: sale.tip_cents,
  };
}

/** One booking's online money: the payment and its fee on one day, a refund often on another. */
function paymentEntries(payment: AccountantRecords["payments"][number], timeZone: string): Entry[] {
  const entries: Entry[] = [];
  if (payment.paid_at) {
    const date = toShopDate(payment.paid_at, timeZone);
    entries.push({
      date,
      type: "Online payment",
      paidWith: "Online",
      amountCents: payment.amount_paid_cents,
    });
    if (payment.processing_fee_cents) {
      entries.push(feeEntry(date, payment.processing_fee_cents));
    }
  }
  if (payment.refunded_at && payment.refunded_cents > 0) {
    entries.push({
      date: toShopDate(payment.refunded_at, timeZone),
      type: "Online refund",
      paidWith: "Online",
      amountCents: -payment.refunded_cents,
    });
  }
  return entries;
}

function feeEntry(date: string, feeCents: number): Entry {
  return { date, type: "Processing fee", paidTo: "Stripe", amountCents: -feeCents };
}

function expenseEntry(expense: AccountantRecords["expenses"][number]): Entry {
  return {
    date: expense.expense_date,
    type: "Expense",
    category: CATEGORY_NAMES[expense.category as ExpenseCategory],
    paidTo: expense.supplier ?? "",
    details: expense.note ?? "",
    amountCents: -expense.amount_cents,
  };
}

function cells(entry: Entry): string[] {
  const { amountCents, taxCents = 0, tipCents = 0 } = entry;
  return [
    entry.date,
    entry.type,
    entry.category ?? "",
    safeText(entry.paidTo ?? ""),
    safeText(entry.details ?? ""),
    entry.paidWith ?? "",
    dollars(amountCents),
    dollars(taxCents),
    dollars(tipCents),
    dollars(amountCents - taxCents - tipCents),
  ];
}
