/** Time still free in the coming days, by the rules booking uses (spec R9). */
import { openDays, type SavedHours } from "./analytics-capacity.ts";
import { occupyingBookings, type OccupyingBooking } from "./booking-hold.ts";
import { addDays, toInstant, toShopDate } from "./booking-time.ts";

const MINUTE_MS = 60_000;

export type OpenHoursInput = {
  hours: readonly SavedHours[];
  bookings: OccupyingBooking[];
  activeProviders: number;
  nowMs: number;
  timeZone: string;
  days: number;
};

/** Minutes are for all chairs together. Today counts from now. */
export type OpenHoursDay = {
  date: string;
  closed: boolean;
  totalMinutes: number;
  freeMinutes: number;
};

export function openHours(input: OpenHoursInput): OpenHoursDay[] {
  const { nowMs, timeZone, activeProviders } = input;
  const week = openDays(input.hours);
  const taken = occupyingBookings(input.bookings, nowMs);
  const today = toShopDate(new Date(nowMs), timeZone);
  return Array.from({ length: input.days }, (_, i) => {
    const date = addDays(today, i);
    const day = week[new Date(`${date}T00:00:00Z`).getUTCDay()]!;
    if (day.closed) return { date, closed: true, totalMinutes: 0, freeMinutes: 0 };
    // Real moments, so the day the clocks change has its true length.
    const start = Math.max(toInstant(date, day.open, timeZone).getTime(), nowMs);
    const end = Math.max(toInstant(date, day.close, timeZone).getTime(), start);
    return {
      date,
      closed: false,
      totalMinutes: toWholeMinutes((end - start) * activeProviders),
      freeMinutes: toWholeMinutes(freeChairMs(taken, start, end, activeProviders)),
    };
  });
}

const toWholeMinutes = (ms: number): number => Math.floor(ms / MINUTE_MS);

/** Between two moments where nothing starts or ends, the number of free chairs doesn't change. */
function freeChairMs(
  taken: readonly OccupyingBooking[],
  start: number,
  end: number,
  chairs: number,
): number {
  const inside = taken.flatMap((b) => [b.start, b.end]).filter((ms) => ms > start && ms < end);
  const edges = [...new Set([start, ...inside, end])].sort((a, b) => a - b);
  return edges.slice(1).reduce((total, to, i) => {
    const from = edges[i]!;
    const busy = taken.filter((b) => b.start < to && b.end > from).length;
    return total + Math.max(chairs - busy, 0) * (to - from);
  }, 0);
}

const HALF_HOUR = 30;

/** Rounded down to half hours: never more than there is. */
export const hoursLabel = (minutes: number): string => `${Math.floor(minutes / HALF_HOUR) / 2}h`;

export function openText({ closed, freeMinutes, totalMinutes }: OpenHoursDay): string {
  if (closed) return "Closed";
  if (totalMinutes < HALF_HOUR) return "Closed for the day";
  if (freeMinutes === 0) return "Fully booked";
  if (freeMinutes < HALF_HOUR) return "Less than half an hour open";
  return `${hoursLabel(freeMinutes)} open of ${hoursLabel(totalMinutes)}`;
}

/** "Tue 29". The date is already the shop's own, so no time zone is involved. */
export function dayName(date: string): string {
  const day = new Date(`${date}T00:00:00Z`);
  const weekday = day.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });
  return `${weekday} ${day.getUTCDate()}`;
}
