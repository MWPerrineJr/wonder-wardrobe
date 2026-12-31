/**
 * Appointments follow the shop's clock: a 9:00 opening is 9:00 at the shop, wherever the
 * customer is. Intl knows each zone's offset on any date, so clock changes are handled.
 */

/** Shops that existed before they could choose one. Same default as shops.timezone. */
export const DEFAULT_TIME_ZONE = "America/Chicago";

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

export function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return value !== "";
  } catch {
    return false;
  }
}

/** The zone this device is set to. */
export function deviceTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

const formatters = new Map<string, Intl.DateTimeFormat>();

/** Kept, because making one takes far longer than using it, and a year of analytics needs thousands. */
function formatterFor(options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = JSON.stringify(options);
  const formatter = formatters.get(key) ?? new Intl.DateTimeFormat("en-US", options);
  formatters.set(key, formatter);
  return formatter;
}

/** Far more than three years of a busy shop, and only a few megabytes. */
const MOST_OFFSETS = 100_000;
const offsets = new Map<string, number>();

/**
 * How far the zone is ahead of UTC at a moment, in milliseconds. Kept, because working it out is
 * slow, and three years of appointments ask for the same minutes again and again. Clocks only
 * change on a whole minute.
 */
function offsetMs(instantMs: number, timeZone: string): number {
  const minute = Math.floor(instantMs / MINUTE_MS);
  const key = `${timeZone} ${minute}`;
  const offset = offsets.get(key) ?? findOffsetMs(minute * MINUTE_MS, timeZone);
  // Starting over now and then keeps a server that runs for months from filling its memory.
  if (offsets.size >= MOST_OFFSETS) offsets.clear();
  offsets.set(key, offset);
  return offset;
}

function findOffsetMs(instantMs: number, timeZone: string): number {
  const name = formatterFor({ timeZone, timeZoneName: "longOffset" })
    .formatToParts(instantMs)
    .find((part) => part.type === "timeZoneName")?.value;
  // "GMT-05:00", or just "GMT" when there is no offset.
  const match = /([+-])(\d{2}):(\d{2})/.exec(name ?? "");
  if (!match) return 0;
  const minutes = Number(match[2]) * 60 + Number(match[3]);
  return (match[1] === "-" ? -minutes : minutes) * MINUTE_MS;
}

/** A date and time on the shop's clock -> the exact moment. */
export function toInstant(date: string, time: string, timeZone: string): Date {
  const wallClockMs = Date.parse(`${date}T${time}:00Z`);
  // The offset only changes at a clock change, so it is one of these two.
  const offsetBefore = offsetMs(wallClockMs - DAY_MS, timeZone);
  const offsetAfter = offsetMs(wallClockMs + DAY_MS, timeZone);
  for (const offset of [offsetBefore, offsetAfter]) {
    const instantMs = wallClockMs - offset;
    if (offsetMs(instantMs, timeZone) === offset) return new Date(instantMs);
  }
  // A time the clocks skip: 2:30 becomes 3:30.
  return new Date(wallClockMs - offsetBefore);
}

/** The calendar date (YYYY-MM-DD) at the shop at a moment. */
export function toShopDate(instant: Date | string, timeZone: string): string {
  const instantMs = new Date(instant).getTime();
  return new Date(instantMs + offsetMs(instantMs, timeZone)).toISOString().slice(0, 10);
}

/** Moves a YYYY-MM-DD date by whole calendar days. */
export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** A moment as the shop's clock shows it, whatever zone the reader is in. */
export function formatShopTime(
  instant: Date | string,
  timeZone: string,
  options: Intl.DateTimeFormatOptions,
): string {
  return formatterFor({ ...options, timeZone }).format(new Date(instant));
}

/** What people call the zone, such as "Central Time". */
export function zoneName(timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    timeZoneName: "longGeneric",
  }).formatToParts();
  return parts.find((part) => part.type === "timeZoneName")?.value ?? timeZone;
}
