/** The sales file an owner downloads (spec R32): one row for each sale, void or refund. */
import { formatShopTime } from "./booking-time.ts";
import { csvText, dollars, itemLabel, safeText } from "./csv.ts";

export type CsvSale = {
  id: string;
  kind: string;
  corrects_sale_id: string | null;
  shop_date: string;
  created_at: string;
  subtotal_cents: number;
  discount_cents: number;
  cash_discount_cents: number;
  tax_cents: number;
  tip_cents: number;
  tip_provider_name: string | null;
  total_cents: number;
  deposit_cents: number;
  items: readonly { name: string; quantity: number; provider_name: string | null }[];
  payments: readonly { method: string; amount_cents: number }[];
};

export const KIND_NAMES: Record<string, string> = { sale: "Sale", void: "Void", refund: "Refund" };

type Column = [heading: string, value: (sale: CsvSale, timeZone: string) => string];

const COLUMNS: Column[] = [
  ["Date", (s) => s.shop_date],
  ["Time", (s, zone) => shopTime(s.created_at, zone)],
  ["Type", (s) => KIND_NAMES[s.kind] ?? s.kind],
  ["Sale", (s) => s.id],
  ["Corrects sale", (s) => s.corrects_sale_id ?? ""],
  ["Items", (s) => safeText(s.items.map(itemLabel).join("; "))],
  ["Providers", (s) => safeText(providerNames(s))],
  ["Services and products", (s) => dollars(s.subtotal_cents)],
  ["Discount", (s) => dollars(s.discount_cents)],
  ["Cash discount", (s) => dollars(s.cash_discount_cents)],
  ["Tax", (s) => dollars(s.tax_cents)],
  ["Tip", (s) => dollars(s.tip_cents)],
  ["Tip for", (s) => safeText(s.tip_cents === 0 ? "" : (s.tip_provider_name ?? ""))],
  ["Total", (s) => dollars(s.total_cents)],
  ["Paid online before", (s) => dollars(s.deposit_cents)],
  ["Cash", (s) => paidBy(s, "cash")],
  ["Own card reader", (s) => paidBy(s, "own_card")],
  ["Other", (s) => paidBy(s, "other")],
  // Last, so the columns before them stay where an owner's spreadsheet expects them.
  ["Cash App", (s) => paidBy(s, "cash_app")],
  ["Venmo", (s) => paidBy(s, "venmo")],
  ["PayPal", (s) => paidBy(s, "paypal")],
  ["Square", (s) => paidBy(s, "square")],
  ["Pay by phone", (s) => paidBy(s, "phone")],
];

export function salesCsv(sales: readonly CsvSale[], timeZone: string): string {
  return csvText([
    COLUMNS.map(([heading]) => heading),
    ...sales.map((sale) => COLUMNS.map(([, value]) => value(sale, timeZone))),
  ]);
}

/** With a plain space: Intl puts a narrow one before AM and PM. */
function shopTime(instant: string, timeZone: string): string {
  return formatShopTime(instant, timeZone, { hour: "numeric", minute: "2-digit" }).replace(
    /\s/g,
    " ",
  );
}

function providerNames(sale: CsvSale): string {
  return [...new Set(sale.items.map((item) => item.provider_name).filter(Boolean))].join("; ");
}

function paidBy(sale: CsvSale, method: string): string {
  return dollars(
    sale.payments
      .filter((payment) => payment.method === method)
      .reduce((total, payment) => total + payment.amount_cents, 0),
  );
}
