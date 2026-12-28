/** New and returning clients in a range (spec R9), by the same rules as the Clients tab (R11). */
import { isBooked } from "./analytics-sales.ts";
import type { Retention } from "./analytics-types.ts";
import { clientKey, isVisit, type ClientBooking } from "./clients.ts";

export type EarlierVisit = ClientBooking & { id: string; status: string };
export type Visit = EarlierVisit & { price_cents: number };

const TOP_REPEAT = 5;

/** Nobody can say who a deleted account was, so each of its visits counts as someone new. */
const keyOf = (visit: EarlierVisit): string => clientKey(visit) ?? `deleted:${visit.id}`;

/** The ids of visits by someone who had already been in. Visits must be oldest first. */
export function returningVisits(
  visits: readonly Visit[],
  earlier: readonly EarlierVisit[],
): ReadonlySet<string> {
  const seen = new Set(earlier.filter(isVisit).map(keyOf));
  const returning = new Set<string>();
  for (const visit of visits.filter(isVisit)) {
    if (seen.has(keyOf(visit))) returning.add(visit.id);
    seen.add(keyOf(visit));
  }
  return returning;
}

export function clientMix(visits: readonly Visit[], earlier: readonly EarlierVisit[]): Retention {
  const before = new Set(earlier.filter(isVisit).map(keyOf));
  const clients = new Map<string, { name: string; visits: number; revenueCents: number }>();
  for (const visit of visits.filter(isVisit)) {
    const client = clients.get(keyOf(visit)) ?? { name: "Guest", visits: 0, revenueCents: 0 };
    client.visits += 1;
    if (isBooked(visit)) client.revenueCents += visit.price_cents;
    client.name = visit.customer_name?.trim() || client.name;
    clients.set(keyOf(visit), client);
  }
  const returningCustomers = [...clients].filter(
    ([key, client]) => before.has(key) || client.visits > 1,
  ).length;
  const repeat = [...clients.values()]
    .filter((client) => client.visits > 1)
    .sort((a, b) => b.visits - a.visits || b.revenueCents - a.revenueCents);
  return {
    newCustomers: clients.size - returningCustomers,
    returningCustomers,
    returningSharePct: clients.size === 0 ? 0 : (returningCustomers / clients.size) * 100,
    repeatCustomers: repeat.length,
    topRepeat: repeat.slice(0, TOP_REPEAT),
  };
}
