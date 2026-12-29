import type { Granularity } from "./analytics-types.ts";
import { addDays, formatShopTime, toShopDate } from "./booking-time.ts";

/** 0 is Sunday, for a YYYY-MM-DD date. */
export function weekdayOf(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

/** The first date of the day, Monday-based week or month that a shop's date falls in. */
function bucketStart(date: string, granularity: Granularity): string {
  if (granularity === "month") return `${date.slice(0, 7)}-01`;
  if (granularity === "week") return addDays(date, -((weekdayOf(date) + 6) % 7));
  return date;
}

function nextBucket(key: string, granularity: Granularity): string {
  if (granularity === "day") return addDays(key, 1);
  if (granularity === "week") return addDays(key, 7);
  // 31 days after the 1st is always in the next month.
  return bucketStart(addDays(key, 31), "month");
}

/** Which point of a chart a moment belongs to, by the shop's calendar. */
export function bucketKey(
  instant: Date | string,
  granularity: Granularity,
  timeZone: string,
): string {
  return bucketStart(toShopDate(instant, timeZone), granularity);
}

export function bucketKeys(
  start: Date,
  end: Date,
  granularity: Granularity,
  timeZone: string,
): string[] {
  const keys: string[] = [];
  const last = bucketKey(end, granularity, timeZone);
  let key = bucketKey(start, granularity, timeZone);
  while (key <= last) {
    keys.push(key);
    key = nextBucket(key, granularity);
  }
  return keys;
}

export function bucketLabel(key: string, granularity: Granularity): string {
  const options: Intl.DateTimeFormatOptions =
    granularity === "month"
      ? { month: "short", year: "numeric" }
      : { month: "short", day: "numeric" };
  return formatShopTime(`${key}T00:00:00Z`, "UTC", options);
}

/** The weekday (0 is Sunday) and hour the shop's clock shows at a moment. */
export function shopWeekdayAndHour(
  instant: Date | string,
  timeZone: string,
): { weekday: number; hour: number } {
  return {
    weekday: weekdayOf(toShopDate(instant, timeZone)),
    hour: Number(formatShopTime(instant, timeZone, { hour: "2-digit", hourCycle: "h23" })),
  };
}
