/** Calendar months as YYYY-MM, and dates as YYYY-MM-DD. No clock or time zone is involved. */

export const monthOf = (date: string): string => date.slice(0, 7);

/** Day 0 of a month is the last day of the one before. */
function utcDate(month: string, monthsLater: number, day: number): string {
  const [year, number] = month.split("-").map(Number);
  return new Date(Date.UTC(year!, number! - 1 + monthsLater, day)).toISOString().slice(0, 10);
}

export const addMonths = (month: string, months: number): string =>
  monthOf(utcDate(month, months, 1));

export const lastDayOf = (month: string): string => utcDate(month, 1, 0);

/** "December 2026" */
export const monthName = (month: string): string =>
  new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${month}-01T00:00:00Z`),
  );
