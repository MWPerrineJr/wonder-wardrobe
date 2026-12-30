/** Sales by service and by provider, as charged at checkout (spec R9). */
import { isCheckedOut } from "./checked-out.ts";

const BOOKED_STATUSES = new Set(["completed", "confirmed"]);
const PRODUCTS = "Products";
export const PRODUCTS_ROW_ID = "products";
/** Sales and appointments nobody is named for. */
export const UNASSIGNED_ID = "unassigned";

/** Not a cancellation or no-show, and not still waiting for a payment. */
export const isBooked = (booking: { status: string }): boolean =>
  BOOKED_STATUSES.has(booking.status);

export type Appointment = {
  id: string;
  status: string;
  price_cents: number;
  service_id: string;
  provider_id: string | null;
  /** All of its sales and corrections, also those made outside the range. */
  sales: readonly { kind: string }[];
};

/** A sale, or a void or refund, whose amounts are negative (R31). */
export type SaleEntry = {
  id: string;
  kind: string;
  corrects_sale_id: string | null;
  items: readonly {
    kind: string;
    name: string;
    provider_id: string | null;
    provider_name: string | null;
    quantity: number;
    total_cents: number;
    tax_cents: number;
  }[];
};

/** One thing sold: a line of a ticket, or an appointment that isn't checked out. */
export type SalesLine = {
  visitId: string;
  isProduct: boolean;
  name: string;
  providerId: string | null;
  providerName: string | null;
  /** Zero for a refund: the money goes back, but the visit happened. */
  count: number;
  cents: number;
};

export type SalesRow = {
  id: string;
  name: string;
  count: number;
  salesCents: number;
  averageCents: number;
  sharePct: number;
};

/**
 * A checked-out appointment counts through its sale, on the day of the sale, and never through
 * its list price: otherwise one with a sale outside the range would count in both ranges.
 */
export function salesLines(
  appointments: readonly Appointment[],
  sales: readonly SaleEntry[],
  serviceNames: ReadonlyMap<string, string>,
): SalesLine[] {
  const atListPrice = appointments
    .filter((a) => isBooked(a) && !isCheckedOut(a.sales))
    .map((a) => ({
      visitId: a.id,
      isProduct: false,
      name: serviceName(a, serviceNames),
      providerId: a.provider_id,
      providerName: null,
      count: 1,
      cents: a.price_cents,
    }));
  return [...atListPrice, ...withoutVoided(sales).flatMap(ticketLines)];
}

export const serviceName = (
  { service_id }: { service_id: string },
  names: ReadonlyMap<string, string>,
): string => names.get(service_id) ?? "Removed service";

/** A voided sale never happened. The list must hold its void, also when that came after the range. */
function withoutVoided(sales: readonly SaleEntry[]): SaleEntry[] {
  const voids = sales.filter((entry) => entry.kind === "void");
  const voidedIds = new Set(voids.map((entry) => entry.corrects_sale_id));
  return sales.filter((entry) => entry.kind !== "void" && !voidedIds.has(entry.id));
}

/** After discounts and before tax, as in the daily totals (R32). Tips aren't in the lines. */
function ticketLines(entry: SaleEntry): SalesLine[] {
  return entry.items.map((item) => ({
    visitId: entry.id,
    isProduct: item.kind === "product",
    name: item.name,
    providerId: item.provider_id,
    providerName: item.provider_name,
    count: entry.kind === "sale" ? item.quantity : 0,
    cents: item.total_cents - item.tax_cents,
  }));
}

export const serviceRow = (name: string) => ({ id: `service:${name}`, name });

/** By name, because a ticket keeps a service's name but not which one on the menu it was. */
export function salesByService(lines: readonly SalesLine[]): SalesRow[] {
  return salesRows(
    lines,
    (line) => (line.isProduct ? { id: PRODUCTS_ROW_ID, name: PRODUCTS } : serviceRow(line.name)),
    unitsSold,
  );
}

/** What the products line of the services is made of. */
export function salesByProduct(lines: readonly SalesLine[]): SalesRow[] {
  return salesRows(
    lines.filter((line) => line.isProduct),
    ({ name }) => ({ id: `product:${name}`, name }),
    unitsSold,
  );
}

const unitsSold = (lines: readonly SalesLine[]): number =>
  lines.reduce((total, line) => total + line.count, 0);

/** A removed provider has no id any more, but the sale kept the name. */
function providerRow(
  id: string | null,
  savedName: string | null,
  names: ReadonlyMap<string, string>,
): { id: string; name: string } {
  if (id) return { id, name: names.get(id) ?? "Former provider" };
  return savedName
    ? { id: `removed:${savedName}`, name: savedName }
    : { id: UNASSIGNED_ID, name: "Unassigned" };
}

/** Which row of the providers an appointment belongs to. */
export function appointmentProviderRow(
  appointment: {
    provider_id: string | null;
    sales: readonly {
      items: readonly { kind: string; provider_id: string | null; provider_name: string | null }[];
    }[];
  },
  names: ReadonlyMap<string, string>,
): { id: string; name: string } {
  const removed = appointment.sales
    .flatMap((entry) => entry.items)
    .find((item) => item.kind === "service" && !item.provider_id && item.provider_name);
  return providerRow(appointment.provider_id, removed?.provider_name ?? null, names);
}

/** Counts visits: a ticket is one for each provider on it, however many lines they have. */
export function salesByProvider(
  lines: readonly SalesLine[],
  providerNames: ReadonlyMap<string, string>,
): SalesRow[] {
  return salesRows(
    lines,
    ({ providerId, providerName }) => providerRow(providerId, providerName, providerNames),
    (group) => new Set(group.filter((line) => line.count > 0).map((line) => line.visitId)).size,
  );
}

/** Highest first. A row can be below zero, when an older sale was refunded in the range. */
function salesRows(
  lines: readonly SalesLine[],
  groupOf: (line: SalesLine) => { id: string; name: string },
  countOf: (group: readonly SalesLine[]) => number,
): SalesRow[] {
  const groups = new Map<string, { name: string; lines: SalesLine[] }>();
  for (const line of lines) {
    const { id, name } = groupOf(line);
    const group = groups.get(id) ?? { name, lines: [] };
    group.lines.push(line);
    groups.set(id, group);
  }
  const rows = [...groups].map(([id, group]) => ({
    id,
    name: group.name,
    count: countOf(group.lines),
    salesCents: group.lines.reduce((total, line) => total + line.cents, 0),
  }));
  const soldCents = rows.reduce((total, row) => total + Math.max(row.salesCents, 0), 0);
  return rows
    .map((row) => ({
      ...row,
      averageCents: row.count === 0 ? 0 : Math.round(row.salesCents / row.count),
      sharePct: soldCents === 0 ? 0 : (Math.max(row.salesCents, 0) / soldCents) * 100,
    }))
    .sort((a, b) => b.salesCents - a.salesCents);
}
