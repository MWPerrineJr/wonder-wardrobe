/** The sentence above each chart, by fixed rules (spec R9). It says what happened, never why. */
import type { Granularity, LostAppointments, SeriesPoint, TrendValue } from "./analytics-types.ts";

/** The second part is shown in bold. */
export type Sentence = readonly [before: string, strong?: string, after?: string];

/** Below this, a share or a pattern is mostly chance. */
const ENOUGH_APPOINTMENTS = 10;

/** Cents only when there are any: $40, $40.50. */
export function money(cents: number): string {
  return (cents / 100).toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: cents % 100 === 0 ? 0 : 2,
  });
}

/** The highest one, or none when two tie or there's nothing to choose from. */
function onlyHighest<Row>(rows: readonly Row[], valueOf: (row: Row) => number): Row | null {
  const [first, second] = [...rows].sort((a, b) => valueOf(b) - valueOf(a));
  return first && second && valueOf(first) > valueOf(second) ? first : null;
}

type MoneyPoint = Pick<SeriesPoint, "bucket" | "revenueCollectedCents">;

export function bestPoint<Point extends MoneyPoint>(series: readonly Point[]): Point | null {
  return onlyHighest(
    series.filter((point) => point.revenueCollectedCents > 0),
    (point) => point.revenueCollectedCents,
  );
}

const BEST: Record<Granularity, { words: string; date: Intl.DateTimeFormatOptions }> = {
  day: { words: "day was", date: { weekday: "long", month: "long", day: "numeric" } },
  week: { words: "week started on", date: { month: "long", day: "numeric" } },
  month: { words: "month was", date: { month: "long", year: "numeric" } },
};

function bestText(series: readonly MoneyPoint[], granularity: Granularity): string {
  const best = bestPoint(series);
  if (!best) return "";
  const { words, date } = BEST[granularity];
  // The bucket is already the shop's own date, so no time zone is involved.
  const day = new Date(`${best.bucket}T00:00:00Z`);
  return ` Your best ${words} ${day.toLocaleDateString("en-US", { ...date, timeZone: "UTC" })}.`;
}

export const periodBefore = (days: number): string =>
  days === 1 ? "the day before" : `the ${days} days before`;

export function moneySentence(input: {
  received: TrendValue;
  days: number;
  granularity: Granularity;
  series: readonly MoneyPoint[];
}): Sentence {
  const { current, previous } = input.received;
  const before = periodBefore(input.days);
  const inBefore = `${input.days === 1 ? "on" : "in"} ${before}`;
  if (current < 0) return ["You gave back ", money(-current), " more than you received."];
  if (current === 0) {
    const was = `${inBefore[0]!.toUpperCase()}${inBefore.slice(1)} it was ${money(previous)}.`;
    return [`No money came in.${previous > 0 ? ` ${was}` : ""}`];
  }
  const best = bestText(input.series, input.granularity);
  if (previous === 0) {
    const none = ` Nothing came in ${input.days === 1 ? "on" : "during"} ${before}.`;
    return ["You received ", money(current), `.${none}${best}`];
  }
  const difference = current - previous;
  const compared =
    difference === 0
      ? `, the same as ${inBefore}.`
      : `, ${money(Math.abs(difference))} ${difference > 0 ? "more" : "less"} than ${inBefore}.`;
  return ["You received ", money(current), `${compared}${best}`];
}

export function keptLostSentence(input: { total: number; lost: LostAppointments }): Sentence {
  const { total } = input;
  const { cancelled, noShow, cents } = input.lost;
  const lost = cancelled + noShow;
  if (total === 0) return ["No appointments."];
  if (lost === 0) {
    return total === 1
      ? ["Your only appointment wasn't cancelled or missed."]
      : ["Nobody cancelled or missed any of your ", String(total), " appointments."];
  }
  const share = total >= ENOUGH_APPOINTMENTS ? ` (${shareText(lost, total)})` : "";
  const worth = `, worth ${money(cents)} at list prices: ${howLost(cancelled, noShow)}.`;
  if (total === 1) return ["You lost ", "your only appointment", worth];
  return ["You lost ", `${lost} of ${total}`, ` appointments${share}${worth}`];
}

/** Part of a whole is never rounded to nothing or to all of it. */
function shareText(part: number, whole: number): string {
  const percent = Math.round((part / whole) * 100);
  if (percent === 0) return "less than 1%";
  return `${part < whole ? Math.min(percent, 99) : percent}%`;
}

function howLost(cancelled: number, noShow: number): string {
  if (noShow === 0) return cancelled === 1 ? "it was cancelled" : "all were cancelled";
  if (cancelled === 0) return noShow === 1 ? "it was a no-show" : "all were no-shows";
  return `${cancelled} ${cancelled === 1 ? "was" : "were"} cancelled and ${noShow} didn't show up`;
}
