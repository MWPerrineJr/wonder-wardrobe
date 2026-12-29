import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { capacity, weekHours, type SavedHours } from "./analytics-capacity.ts";

const day = (weekday: number, open: string, close: string): SavedHours => ({
  weekday,
  open_time: `${open}:00`,
  close_time: `${close}:00`,
  is_closed: false,
});
const closed = (weekday: number): SavedHours => ({
  ...day(weekday, "09:00", "17:00"),
  is_closed: true,
});
/** Open on Monday only, for 7.5 hours. */
const HOURS = [day(1, "09:30", "17:00"), ...[0, 2, 3, 4, 5, 6].map(closed)];

const ONE_WEEK = Array<number>(7).fill(1);

describe("capacity", () => {
  it("counts the weekdays that are in the dates, not an average week", () => {
    const openMinutes = (weekdayCounts: number[]) =>
      capacity({ hours: HOURS, bookedMinutes: 0, weekdayCounts, providers: 1 }).openMinutes;
    assert.equal(openMinutes([0, 2, 1, 0, 0, 0, 0]), 900);
    assert.equal(openMinutes([1, 0, 1, 1, 1, 1, 1]), 0);
  });

  it("counts half hours", () => {
    assert.equal(
      capacity({ hours: HOURS, bookedMinutes: 0, weekdayCounts: ONE_WEEK, providers: 1 })
        .openMinutes,
      450,
    );
  });

  it("gives every active provider a chair", () => {
    // Three providers, each booked a third of the day.
    const { openMinutes, capacityUsedPct } = capacity({
      hours: HOURS,
      bookedMinutes: 3 * 150,
      weekdayCounts: ONE_WEEK,
      providers: 3,
    });
    assert.equal(openMinutes, 1_350);
    assert.equal(Math.round(capacityUsedPct), 33);
  });

  it("never goes above 100%, and counts one chair when no provider is active", () => {
    const full = capacity({
      hours: HOURS,
      bookedMinutes: 900,
      weekdayCounts: ONE_WEEK,
      providers: 0,
    });
    assert.equal(full.openMinutes, 450);
    assert.equal(full.capacityUsedPct, 100);
  });

  it("is zero for a shop that is closed all week", () => {
    const hours = [0, 1, 2, 3, 4, 5, 6].map(closed);
    const none = capacity({ hours, bookedMinutes: 60, weekdayCounts: ONE_WEEK, providers: 1 });
    assert.deepEqual(none, { openMinutes: 0, capacityUsedPct: 0 });
  });
});

describe("weekHours", () => {
  it("shows an hour as open when the shop is open for part of it", () => {
    const monday = weekHours([day(1, "09:30", "17:30")])[1];
    assert.deepEqual(monday, { weekday: 1, openHour: 9, closeHour: 18, closed: false });
  });

  it("uses the hours booking uses for a day the owner never set", () => {
    const sunday = weekHours([])[0];
    assert.deepEqual(sunday, { weekday: 0, openHour: 9, closeHour: 18, closed: false });
    const all = capacity({ hours: [], bookedMinutes: 0, weekdayCounts: ONE_WEEK, providers: 1 });
    assert.equal(all.openMinutes, 7 * 9 * 60);
  });
});
