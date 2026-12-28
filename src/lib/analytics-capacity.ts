/** How much of the shop's open time was booked (spec R9). */
import type { Utilization } from "./analytics-types.ts";
import { DEFAULT_CLOSE, DEFAULT_OPEN, toMinutes } from "./slot-grid.ts";

export type SavedHours = {
  weekday: number;
  open_time: string;
  close_time: string;
  is_closed: boolean;
};

type OpenDay = { weekday: number; openMinute: number; closeMinute: number; closed: boolean };

function week(hours: readonly SavedHours[]): OpenDay[] {
  return Array.from({ length: 7 }, (_, weekday) => {
    const saved = hours.find((day) => day.weekday === weekday);
    return {
      weekday,
      openMinute: toMinutes((saved?.open_time ?? DEFAULT_OPEN).slice(0, 5)),
      closeMinute: toMinutes((saved?.close_time ?? DEFAULT_CLOSE).slice(0, 5)),
      closed: saved?.is_closed ?? false,
    };
  });
}

/** Whole hours for the chart: one the shop is open for part of is shown as open. */
export function weekHours(hours: readonly SavedHours[]): Utilization["openHours"] {
  return week(hours).map(({ weekday, openMinute, closeMinute, closed }) => ({
    weekday,
    openHour: Math.floor(openMinute / 60),
    closeHour: Math.ceil(closeMinute / 60),
    closed,
  }));
}

/** Everyone's booked time against a chair for each active provider. */
export function capacity(input: {
  hours: readonly SavedHours[];
  bookedMinutes: number;
  days: number;
  providers: number;
}): { openMinutes: number; capacityUsedPct: number } {
  const weekMinutes = week(input.hours)
    .filter((day) => !day.closed)
    .reduce((total, day) => total + day.closeMinute - day.openMinute, 0);
  const chairs = Math.max(input.providers, 1);
  const openMinutes = Math.round(weekMinutes * (input.days / 7) * chairs);
  return {
    openMinutes,
    capacityUsedPct:
      openMinutes === 0 ? 0 : Math.min((input.bookedMinutes / openMinutes) * 100, 100),
  };
}
