/** The sentence above each chart, by fixed rules (spec R9). It says what happened, never why. */
import { RETURN_DAYS } from "./analytics-return.ts";
import { UNASSIGNED_ID } from "./analytics-sales.ts";
import type {
  Granularity,
  HourFullness,
  LostAppointments,
  Retention,
  ReturnMonth,
  SeriesPoint,
  SurveyStats,
  TrendValue,
} from "./analytics-types.ts";
import { monthName } from "./months.ts";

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

/** Sold less often than this, one visit decides what an hour earned. */
const ENOUGH_SOLD = 3;

export type SalesLeader = {
  id: string;
  name: string;
  sold: number;
  cents: number;
  centsPerHour: number | null;
};

/** For the table of services and the one of providers. */
export function salesSentence(rows: readonly SalesLeader[]): Sentence {
  const total = rows.reduce((sum, row) => sum + row.cents, 0);
  const sellers = rows.filter((row) => row.cents > 0);
  if (sellers.length === 0) {
    return total < 0 ? ["", money(-total), " more was refunded than sold."] : ["Nothing was sold."];
  }
  const named = sellers.filter((row) => row.id !== UNASSIGNED_ID);
  if (named.length === 1) {
    const [{ name, cents }] = named as [SalesLeader];
    return sellers.length === 1
      ? ["", name, ` brought in all of it, ${money(cents)}.`]
      : ["", name, ` brought in ${money(cents)} of ${money(total)}.`];
  }
  const top = onlyHighest(named, (row) => row.cents);
  if (!top) return ["Together they brought in ", money(total), "."];
  const most = ` brought in the most, ${money(top.cents)}`;
  const perHour = bestPerHour(rows);
  if (!perHour) return ["", top.name, `${most}.`];
  const earned = `the most for each booked hour, ${money(perHour.centsPerHour ?? 0)}.`;
  return perHour.id === top.id
    ? ["", top.name, `${most}, and ${earned}`]
    : ["", top.name, `${most}. ${perHour.name} earned ${earned}`];
}

function bestPerHour(rows: readonly SalesLeader[]): SalesLeader | null {
  if (rows.reduce((sum, row) => sum + row.sold, 0) < ENOUGH_APPOINTMENTS) return null;
  const timed = rows.filter(
    (row) => row.centsPerHour !== null && row.sold >= ENOUGH_SOLD && row.id !== UNASSIGNED_ID,
  );
  return onlyHighest(timed, (row) => row.centsPerHour ?? 0);
}

const WEEKDAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

export const weekdayName = (weekday: number): string => WEEKDAY_NAMES[weekday] ?? "";

/** "2 pm" */
export const hourName = (hour: number): string => `${hour % 12 || 12} ${hour < 12 ? "am" : "pm"}`;

export const hourOfWeek = ({ weekday, hour }: { weekday: number; hour: number }): string =>
  `${weekdayName(weekday)} at ${hourName(hour)}`;

/** Compared as shown: two hours that both read "7%" are equally empty to the reader. */
const shownPct = (row: { fullPct: number }): number => Math.round(row.fullPct);
const lowest = <Row extends { fullPct: number }>(rows: readonly Row[]): Row | null =>
  onlyHighest(rows, (row) => -shownPct(row));

/** None when two tie, or there are too few appointments to tell. */
export function emptiestHour(
  hours: readonly HourFullness[],
  keptAppointments: number,
): HourFullness | null {
  return keptAppointments < ENOUGH_APPOINTMENTS ? null : lowest(hours);
}

function fullPctOf(hours: readonly HourFullness[]): number {
  const open = hours.reduce((sum, hour) => sum + hour.openMinutes, 0);
  return hours.reduce((sum, hour) => sum + hour.fullPct * hour.openMinutes, 0) / open;
}

function emptiestDay(hours: readonly HourFullness[]) {
  const weekdays = [...new Set(hours.map((hour) => hour.weekday))];
  return lowest(
    weekdays.map((weekday) => ({
      weekday,
      fullPct: fullPctOf(hours.filter((hour) => hour.weekday === weekday)),
    })),
  );
}

export function hoursSentence(hours: readonly HourFullness[], keptAppointments: number): Sentence {
  if (hours.length === 0) return ["You weren't open on these dates."];
  if (keptAppointments < ENOUGH_APPOINTMENTS) {
    return [`It takes ${ENOUGH_APPOINTMENTS} appointments to say which hours are empty.`];
  }
  const fullest = onlyHighest(hours, shownPct);
  const fullestText = (word: string) =>
    fullest ? ` The fullest${word} is ${hourOfWeek(fullest)}, ${shownPct(fullest)}%.` : "";
  const hour = emptiestHour(hours, keptAppointments);
  if (hour) {
    const rest = `, ${shownPct(hour)}% full.${fullestText("")}`;
    return ["Your emptiest hour is ", hourOfWeek(hour), rest];
  }
  const day = emptiestDay(hours);
  if (day) {
    const rest = `, ${shownPct(day)}% full.${fullestText(" hour")}`;
    return ["Your emptiest day is ", weekdayName(day.weekday), rest];
  }
  const all = `${Math.round(fullPctOf(hours))}% full`;
  return ["Your open hours were ", all, `.${fullestText("")}`];
}

const GOOD_RATING = 4;
const HIGHEST_RATING = 5;

export function ratingsSentence(counts: SurveyStats["ratingCounts"]): Sentence {
  const total = counts.reduce((sum, { count }) => sum + count, 0);
  if (total === 0) return ["No ratings yet."];
  const average = counts.reduce((sum, { rating, count }) => sum + rating * count, 0) / total;
  if (total === 1) return ["Your only rating is ", `${average} out of ${HIGHEST_RATING}`, "."];
  const good = counts
    .filter(({ rating }) => rating >= GOOD_RATING)
    .reduce((sum, { count }) => sum + count, 0);
  const shown = average < HIGHEST_RATING ? Math.min(average, 4.9) : average;
  const howMany =
    good === 0 ? `None of the ${total}` : good === total ? `All ${total}` : `${good} of ${total}`;
  return [
    "Your average is ",
    `${shown.toFixed(1)} out of ${HIGHEST_RATING}`,
    `. ${howMany} ratings were 4 or 5 stars.`,
  ];
}

/** New and returning clients, and who came back. The two load on their own, so either can be null. */
export function clientsSentence(input: {
  mix: Pick<Retention, "newCustomers" | "returningCustomers"> | null;
  days: number;
  months: readonly ReturnMonth[] | null;
}): Sentence {
  const [before, strong, after] = input.mix ? mixSentence(input.mix, input.days) : [];
  const back = cameBackText(input.months ?? []);
  if (before === undefined) return [back];
  const space = back === "" ? "" : " ";
  return strong === undefined
    ? [`${before}${space}${back}`]
    : [before, strong, `${after}${space}${back}`];
}

function mixSentence(
  { newCustomers, returningCustomers }: Pick<Retention, "newCustomers" | "returningCustomers">,
  days: number,
): Sentence {
  const during = days === 1 ? "on this day" : `in these ${days} days`;
  const total = newCustomers + returningCustomers;
  if (total === 0) return [`No clients ${during}.`];
  if (total === 1) {
    return [`Your only client ${during} ${newCustomers === 1 ? "was new" : "had visited before"}.`];
  }
  if (returningCustomers === 0) return [`All ${total} clients ${during} were new.`];
  if (newCustomers === 0) return [`All ${total} clients ${during} had visited before.`];
  return [
    `Of ${total} clients ${during}, `,
    `${newCustomers} ${newCustomers === 1 ? "was" : "were"} new`,
    ` and ${returningCustomers} had visited before.`,
  ];
}

/** The newest month whose clients have all had their time to come back. Months are newest first. */
function cameBackText(months: readonly ReturnMonth[]): string {
  const month = months.find((row) => row.decided === row.newClients);
  if (!month) return "";
  const { newClients, returned } = month;
  const name = monthName(month.month).split(" ")[0];
  const within = `back within ${RETURN_DAYS} days.`;
  if (newClients === 1) {
    return `${name}'s only new client ${returned === 1 ? "was" : "wasn't"} ${within}`;
  }
  if (returned === newClients) return `All ${returned} of ${name}'s new clients were ${within}`;
  const some = returned === 0 ? "None" : String(returned);
  return `${some} of ${name}'s ${newClients} new clients ${returned === 1 ? "was" : "were"} ${within}`;
}
