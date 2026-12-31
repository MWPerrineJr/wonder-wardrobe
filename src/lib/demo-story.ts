/** Who the sample shop is and how busy it gets (spec R35). Everyone and everything here is made up. */
import type { ExpenseCategory } from "./expense-categories.ts";

export const SAMPLE_SHOP = {
  id: "sample-shop",
  name: "The Sample Chair",
  slug: "sample-shop",
  timezone: "America/Chicago",
  address: "100 Example Street, Sampletown, Texas",
  description:
    "A made-up neighborhood barbershop. Four chairs, hot towels, and good conversation if you want it.",
} as const;

/** Whole months before this one. */
export const HISTORY_MONTHS = 36;

/** Sunday first. Closed on Sunday and Monday. */
export const HOURS = Array.from({ length: 7 }, (_, weekday) => ({
  weekday,
  open_time: "09:00",
  close_time: weekday === 6 ? "16:00" : "18:00",
  is_closed: weekday <= 1,
}));

/** Month and day. */
export const HOLIDAYS: readonly string[] = ["01-01", "07-04", "12-25"];

export type Barber = { id: string; name: string; joinedAfterMonths: number };

/** One chair in the first year, three in the second, four in the third. */
export const BARBERS: readonly Barber[] = [
  { id: "barber-1", name: "Marcus Bell", joinedAfterMonths: 0 },
  { id: "barber-2", name: "Dana Whitlock", joinedAfterMonths: 11 },
  { id: "barber-3", name: "Theo Ramos", joinedAfterMonths: 17 },
  { id: "barber-4", name: "Priya Nolan", joinedAfterMonths: 25 },
];

export type Service = {
  id: string;
  name: string;
  minutes: number;
  /** The price in the first, second and third year. */
  dollars: readonly [number, number, number];
  /** How often it's chosen, next to the others. */
  weight: number;
};

export const SERVICES: readonly Service[] = [
  { id: "service-1", name: "Haircut", minutes: 30, dollars: [28, 30, 32], weight: 34 },
  { id: "service-2", name: "Skin fade", minutes: 45, dollars: [34, 36, 40], weight: 24 },
  { id: "service-3", name: "Haircut and beard", minutes: 60, dollars: [44, 48, 52], weight: 18 },
  { id: "service-4", name: "Beard trim", minutes: 15, dollars: [16, 18, 20], weight: 10 },
  { id: "service-5", name: "Kids' cut", minutes: 30, dollars: [20, 22, 24], weight: 9 },
  { id: "service-6", name: "Hot towel shave", minutes: 45, dollars: [32, 34, 36], weight: 5 },
];

export const PRODUCTS = [
  { name: "Matte clay", dollars: 18 },
  { name: "Beard oil", dollars: 16 },
  { name: "Sea salt spray", dollars: 14 },
] as const;

/** 8.25%, on products only. */
export const TAX_RATE_THOUSANDTHS = 8_250;

/** What the barbers wrote down about their regulars. */
export const CLIENT_NOTES = [
  "Low fade, number 2 on the sides. Leave the front a little longer.",
  "Likes a quiet cut. Always asks for the matte clay.",
  "Scissors only on top, tapered neck. Books again before leaving.",
  "Prefers the last appointment of the day. Clean line at the neck.",
  "Number 3 on the sides, parted on the left. Often brings the kids along.",
  "Growing it out: just clean up the edges until spring.",
] as const;

/** Products and deposits came in the third year. */
export const EXTRAS_AFTER_MONTHS = 24;
/** Of the price, when a client books online. */
export const DEPOSIT_PERCENT = 25;

/** January first: quiet after the holidays, busiest just before them. */
const MONTH_DEMAND = [0.72, 0.84, 0.92, 0.95, 0.98, 1, 0.94, 1, 0.92, 0.96, 1.02, 1.3];
/** Sunday first. */
const WEEKDAY_DEMAND = [0, 0, 0.78, 0.86, 0.94, 1.12, 1.2];
const YEAR_DEMAND = [0.6, 0.64, 0.7];
const TUESDAY = 2;
const QUIET_FROM_HOUR = 13;
const QUIET_UNTIL_HOUR = 16;
const NEW_BARBER_MONTHS = 4;
const FULLEST = 0.96;

/** The chance that a free moment is taken. */
export function demand(at: {
  monthsOpen: number;
  /** January is 0. */
  month: number;
  weekday: number;
  hour: number;
  barber: Barber;
}): number {
  const isQuiet =
    at.weekday === TUESDAY && at.hour >= QUIET_FROM_HOUR && at.hour < QUIET_UNTIL_HOUR;
  const monthsHere = at.monthsOpen - at.barber.joinedAfterMonths;
  const settledIn = Math.min(1, 0.6 + (0.4 * monthsHere) / NEW_BARBER_MONTHS);
  const chance =
    YEAR_DEMAND[yearOf(at.monthsOpen)]! *
    MONTH_DEMAND[at.month]! *
    WEEKDAY_DEMAND[at.weekday]! *
    settledIn *
    (isQuiet ? 0.4 : 1);
  return Math.min(chance, FULLEST);
}

/** 0, 1 or 2. The month in progress belongs to the third year. */
export const yearOf = (monthsOpen: number): 0 | 1 | 2 =>
  monthsOpen < 12 ? 0 : monthsOpen < 24 ? 1 : 2;

export type MonthlyExpense = {
  category: ExpenseCategory;
  supplier: string;
  day: number;
  dollars: readonly [number, number, number];
};

export const MONTHLY_EXPENSES: readonly MonthlyExpense[] = [
  { category: "software_phone", supplier: "Phone and software", day: 5, dollars: [95, 210, 330] },
  { category: "rent", supplier: "Building rent", day: 20, dollars: [1400, 1800, 2400] },
  { category: "insurance", supplier: "Shop insurance", day: 14, dollars: [90, 160, 220] },
  { category: "supplies", supplier: "Barber supplies", day: 24, dollars: [180, 420, 680] },
  { category: "marketing", supplier: "Local ads", day: 21, dollars: [60, 150, 240] },
];
/** Of a barber's service sales, paid each week. The owner takes the profit instead. */
export const WAGES_SHARE = 0.52;

export const REVIEW_SENTIMENTS = [
  "very_negative",
  "negative",
  "neutral",
  "positive",
  "very_positive",
] as const;

export const FIRST_NAMES =
  "Aaron Andre Ben Bianca Caleb Carmen Cody Darius Diego Eli Emma Felix Gavin Grace Hector Ivan Jada Jamal Jonah Kira Leo Lena Logan Luis Maya Micah Nadia Nico Omar Owen Paolo Quinn Rafael Reid Rosa Sam Silas Tessa Victor Wes".split(
    " ",
  );
export const LAST_NAMES =
  "Abbott Alder Barlow Beck Briggs Calloway Castro Crane Dalton Delgado Ellery Farrow Finch Garza Grady Hale Harlow Iverson Jarvis Keane Landry Lowell Marsh Mercer Navarro Oakes Ortega Pike Quill Reyes Rowan Sable Shaw Thorne Tran Underhill Vance Wilder Yates Zamora".split(
    " ",
  );
export const AREA_CODES = [
  210, 214, 254, 281, 325, 361, 409, 432, 469, 512, 682, 713, 806, 830, 903,
];
