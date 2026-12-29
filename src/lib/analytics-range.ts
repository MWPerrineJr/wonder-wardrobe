/** The moments the analytics page covers: the last so many days, or chosen dates (spec R9). */
import { weekdayOf } from "./analytics-buckets.ts";
import { addDays, toInstant, toShopDate } from "./booking-time.ts";

/** Dates are YYYY-MM-DD on the shop's calendar, both included. */
export type AnalyticsPeriod = { days: number } | { from: string; to: string };

export type AnalyticsRange = {
  /** Where the period it's compared with starts. That one ends at `start`. */
  previousStart: Date;
  start: Date;
  /** The first moment that isn't in it. */
  end: Date;
  days: number;
  /** How often each weekday is in it, Sunday first. */
  weekdayCounts: number[];
};

/** A leap year. */
export const MAX_DAYS = 366;
const DAY_MS = 24 * 60 * 60 * 1000;

export function analyticsRange(
  period: AnalyticsPeriod,
  timeZone: string,
  now: Date,
): AnalyticsRange {
  return "days" in period ? lastDays(period.days, now) : chosenDates(period, timeZone, now);
}

function lastDays(days: number, now: Date): AnalyticsRange {
  const daysAgo = (count: number) => new Date(now.getTime() - count * DAY_MS);
  return {
    previousStart: daysAgo(2 * days),
    start: daysAgo(days),
    end: now,
    days,
    // An average week. The real days would change the open hours from one day to the next,
    // and with them the AI briefing, which is paid for each time it's written.
    weekdayCounts: Array<number>(7).fill(days / 7),
  };
}

function chosenDates(
  { from, to }: { from: string; to: string },
  timeZone: string,
  now: Date,
): AnalyticsRange {
  if (from > to) throw new Error("The first date must be on or before the last one.");
  if (to > toShopDate(now, timeZone)) throw new Error("Dates can't be after today.");
  const days = (Date.parse(to) - Date.parse(from)) / DAY_MS + 1;
  if (days > MAX_DAYS) throw new Error(`Choose at most ${MAX_DAYS} days.`);

  const midnight = (date: string) => toInstant(date, "00:00", timeZone);
  const weekdayCounts = Array<number>(7).fill(0);
  for (let i = 0; i < days; i += 1) weekdayCounts[weekdayOf(addDays(from, i))] += 1;
  return {
    previousStart: midnight(addDays(from, -days)),
    start: midnight(from),
    end: new Date(Math.min(midnight(addDays(to, 1)).getTime(), now.getTime())),
    days,
    weekdayCounts,
  };
}
