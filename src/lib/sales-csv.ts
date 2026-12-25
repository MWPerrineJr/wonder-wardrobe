/** The sales file an owner downloads (spec R32): one row for each sale, void or refund. */
import { formatShopTime } from "./booking-time.ts";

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

const KIND_NAMES: Record<string, string> = { sale: "Sale", void: "Void", refund: "Refund" };

type Column = [heading: string, value: (sale: CsvSale, timeZone: string) => string];

const COLUMNS: Column[] = [
  ["Date", (s) => s.shop_date],
  ["Time", (s, zone) => shopTime(s.created_at, zone)],
  ["Type", (s) => KIND_NAMES[s.kind] ?? s.kind],
  ["Sale", (s) => s.id],
  ["Corrects sale", (s) => s.corrects_sale_id ?? ""],
  ["Items", (s) => text(s.items.map(itemLabel).join("; "))],
  ["Providers", (s) => text(providerNames(s))],
  ["Services and products", (s) => dollars(s.subtotal_cents)],
  ["Discount", (s) => dollars(s.discount_cents)],
  ["Cash discount", (s) => dollars(s.cash_discount_cents)],
  ["Tax", (s) => dollars(s.tax_cents)],
  ["Tip", (s) => dollars(s.tip_cents)],
  ["Tip for", (s) => text(s.tip_cents === 0 ? "" : (s.tip_provider_name ?? ""))],
  ["Total", (s) => dollars(s.total_cents)],
  ["Paid online before", (s) => dollars(s.deposit_cents)],
  ["Cash", (s) => paidBy(s, "cash")],
  ["Own card reader", (s) => paidBy(s, "own_card")],
  ["Other", (s) => paidBy(s, "other")],
];

export function salesCsv(sales: readonly CsvSale[], timeZone: string): string {
  const rows = [
    COLUMNS.map(([heading]) => heading),
    ...sales.map((sale) => COLUMNS.map(([, value]) => quoted(value(sale, timeZone)))),
  ];
  return rows.map((row) => `${row.join(",")}\r\n`).join("");
}

/** With a plain space: Intl puts a narrow one before AM and PM. */
function shopTime(instant: string, timeZone: string): string {
  return formatShopTime(instant, timeZone, { hour: "numeric", minute: "2-digit" }).replace(
    /\s/g,
    " ",
  );
}

function itemLabel(item: CsvSale["items"][number]): string {
  const quantity = Math.abs(item.quantity);
  return quantity === 1 ? item.name : `${quantity} x ${item.name}`;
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

function dollars(cents: number): string {
  return (cents / 100).toFixed(2);
}

/** Spreadsheets run a cell that starts like this as a formula; an apostrophe makes it text. */
function text(value: string): string {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

function quoted(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}
