/** How full each opening hour is, on the shop's clock (spec R9). */
import { shopWeekdayAndHour } from "./analytics-buckets.ts";
import { openDays, type SavedHours } from "./analytics-capacity.ts";
import type { HourFullness } from "./analytics-types.ts";
import { formatShopTime } from "./booking-time.ts";

const MINUTE_MS = 60_000;
const HOUR_MINUTES = 60;

type Booked = { starts_at: string; ends_at: string };

/** Part of an appointment that lies in one hour of the shop's clock, in minutes of the day. */
type Piece = { weekday: number; from: number; to: number };

/**
 * The time booked in each opening hour, out of the time it was open for every active provider.
 * An hour the shop is open for part of counts that part.
 */
export function hourFullness(input: {
  appointments: readonly Booked[];
  hours: readonly SavedHours[];
  /** How often each weekday is in the range, Sunday first. */
  weekdayCounts: readonly number[];
  providers: number;
  timeZone: string;
}): { hours: HourFullness[]; outsideMinutes: number } {
  const week = openDays(input.hours);
  const chairs = Math.max(input.providers, 1);
  const booked = new Map<string, number>();
  let outsideMinutes = 0;
  for (const piece of input.appointments.flatMap((a) => hourPieces(a, input.timeZone))) {
    const day = week[piece.weekday]!;
    const inside = day.closed ? 0 : overlap(piece, day.openMinute, day.closeMinute);
    const key = `${piece.weekday}-${Math.floor(piece.from / HOUR_MINUTES)}`;
    booked.set(key, (booked.get(key) ?? 0) + inside);
    outsideMinutes += piece.to - piece.from - inside;
  }

  const hours = week.flatMap((day) =>
    Array.from({ length: 24 }, (_, hour) => {
      const whole = { from: hour * HOUR_MINUTES, to: (hour + 1) * HOUR_MINUTES };
      const open = day.closed ? 0 : overlap(whole, day.openMinute, day.closeMinute);
      const openMinutes = open * input.weekdayCounts[day.weekday]! * chairs;
      const bookedMinutes = booked.get(`${day.weekday}-${hour}`) ?? 0;
      return { weekday: day.weekday, hour, openMinutes, bookedMinutes };
    })
      .filter(({ openMinutes }) => openMinutes > 0)
      .map(({ weekday, hour, openMinutes, bookedMinutes }) => ({
        weekday,
        hour,
        fullPct: Math.min((bookedMinutes / openMinutes) * 100, 100),
        openMinutes,
      })),
  );
  return { hours, outsideMinutes: Math.round(outsideMinutes) };
}

const overlap = (piece: { from: number; to: number }, open: number, close: number): number =>
  Math.max(Math.min(piece.to, close) - Math.max(piece.from, open), 0);

/** Cut at every full hour. Clocks change on one, so within a piece they run normally. */
function hourPieces({ starts_at, ends_at }: Booked, timeZone: string): Piece[] {
  const pieces: Piece[] = [];
  const end = Date.parse(ends_at);
  let at = Date.parse(starts_at);
  while (at < end) {
    const moment = new Date(at);
    const { weekday, hour } = shopWeekdayAndHour(moment, timeZone);
    const minute = Number(formatShopTime(moment, timeZone, { minute: "numeric" }));
    const next = Math.min(at + (HOUR_MINUTES - minute) * MINUTE_MS, end);
    const from = hour * HOUR_MINUTES + minute;
    pieces.push({ weekday, from, to: from + (next - at) / MINUTE_MS });
    at = next;
  }
  return pieces;
}
