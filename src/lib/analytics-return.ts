/** How many new clients come back, by the month of their first visit (spec R9). */
import type { ReturnMonth } from "./analytics-types.ts";
import { addDays, toShopDate } from "./booking-time.ts";
import { clientKey, isVisit, type ClientBooking } from "./clients.ts";
import { addMonths, monthOf } from "./months.ts";

/** Longer than the 45 days after which a client is overdue, for those who come every 6 to 8 weeks. */
export const RETURN_DAYS = 60;
const MONTHS_SHOWN = 12;

export type ReturnVisit = ClientBooking & { starts_at: string; status: string };

/** Needs every visit the shop ever had: otherwise an old client looks new. Newest month first. */
export function returnByMonth(
  visits: readonly ReturnVisit[],
  timeZone: string,
  now: Date,
): ReturnMonth[] {
  const today = toShopDate(now, timeZone);
  const firstMonth = addMonths(monthOf(today), 1 - MONTHS_SHOWN);
  const months = new Map<string, ReturnMonth>();
  for (const dates of visitDates(visits, timeZone, now).values()) {
    const [first, second] = [...dates].sort();
    const month = monthOf(first!);
    if (month < firstMonth) continue;
    const row = months.get(month) ?? { month, newClients: 0, decided: 0, returned: 0 };
    const lastChance = addDays(first!, RETURN_DAYS);
    row.newClients += 1;
    // Someone who is back early waits too: counting only them would make the share too high.
    if (lastChance < today) {
      row.decided += 1;
      if (second && second <= lastChance) row.returned += 1;
    }
    months.set(month, row);
  }
  return [...months.values()].sort((a, b) => b.month.localeCompare(a.month));
}

/** The days each client came. Nobody can say who a deleted account was, so those are left out. */
function visitDates(
  visits: readonly ReturnVisit[],
  timeZone: string,
  now: Date,
): ReadonlyMap<string, ReadonlySet<string>> {
  const clients = new Map<string, Set<string>>();
  for (const visit of visits) {
    const key = clientKey(visit);
    if (key === null || !isVisit(visit) || new Date(visit.starts_at) > now) continue;
    const dates = clients.get(key) ?? new Set<string>();
    dates.add(toShopDate(visit.starts_at, timeZone));
    clients.set(key, dates);
  }
  return clients;
}
