/** What the time booked for appointments brought in (spec R9). */
import { isBooked, type SalesRow } from "./analytics-sales.ts";
import type { BookedTime } from "./analytics-types.ts";
import { isCheckedOut } from "./checked-out.ts";

export type TimedAppointment = {
  status: string;
  price_cents: number;
  starts_at: string;
  ends_at: string;
  /** All of its sales and corrections, also those made outside the range. */
  sales: readonly {
    kind: string;
    items: readonly {
      kind: string;
      total_cents: number;
      tax_cents: number;
      provider_id: string | null;
      provider_name: string | null;
    }[];
  }[];
};

type NamedTime = BookedTime & { name: string };

/**
 * Money and time come from the same appointments, so the two always belong together. The sales
 * tables count by the day of the sale instead, and include tickets without an appointment.
 */
export function bookedTime<T extends TimedAppointment>(
  appointments: readonly T[],
  rowOf: (appointment: T) => { id: string; name: string },
  now: Date,
): ReadonlyMap<string, NamedTime> {
  const groups = new Map<string, { name: string; cents: number; minutes: number }>();
  for (const appointment of appointments) {
    if (!isBooked(appointment) || new Date(appointment.ends_at) > now) continue;
    const { id, name } = rowOf(appointment);
    const group = groups.get(id) ?? { name, cents: 0, minutes: 0 };
    group.cents += servicesCents(appointment);
    group.minutes += minutesOf(appointment);
    groups.set(id, group);
  }
  return new Map(
    [...groups].map(([id, { name, cents, minutes }]) => [
      id,
      { name, minutes, centsPerHour: minutes === 0 ? null : Math.round((cents / minutes) * 60) },
    ]),
  );
}

/** Time whose sale was on a day outside the range gets a row of its own, with nothing sold. */
export function withBookedTime(
  rows: readonly SalesRow[],
  times: ReadonlyMap<string, NamedTime>,
): (SalesRow & { time: BookedTime | null })[] {
  const sold = new Set(rows.map((row) => row.id));
  const onlyTime = [...times]
    .filter(([id]) => !sold.has(id))
    .map(([id, { name }]) => ({
      id,
      name,
      count: 0,
      salesCents: 0,
      averageCents: 0,
      sharePct: 0,
    }));
  return [...rows, ...onlyTime].map((row) => ({ ...row, time: times.get(row.id) ?? null }));
}

/** After discounts and refunds, before tax and tips. Products take no time, so they don't count. */
function servicesCents({ sales, price_cents }: TimedAppointment): number {
  if (!isCheckedOut(sales)) return price_cents;
  // A void or refund has negative amounts, so it takes its own sale off.
  return sales
    .flatMap((entry) => entry.items)
    .filter((item) => item.kind === "service")
    .reduce((total, item) => total + item.total_cents - item.tax_cents, 0);
}

function minutesOf({ starts_at, ends_at }: TimedAppointment): number {
  return (new Date(ends_at).getTime() - new Date(starts_at).getTime()) / 60_000;
}
