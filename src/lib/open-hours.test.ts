import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { dayName, hoursLabel, openHours, openText, type OpenHoursInput } from "./open-hours.ts";

const ZONE = "America/Chicago";
/** Monday November 2, 2026, 8:00 in Chicago. The clocks went back the day before. */
const MONDAY_8AM = Date.parse("2026-11-02T14:00:00Z");
const hours = (weekday: number, open = "09:00", close = "17:00", is_closed = false) => ({
  weekday,
  open_time: `${open}:00`,
  close_time: `${close}:00`,
  is_closed,
});
const input = (details: Partial<OpenHoursInput> = {}): OpenHoursInput => ({
  hours: [0, 1, 2, 3, 4, 5, 6].map((weekday) => hours(weekday)),
  bookings: [],
  activeProviders: 1,
  nowMs: MONDAY_8AM,
  timeZone: ZONE,
  days: 7,
  ...details,
});
/** On Monday, by the shop's clock. */
const booking = (from: string, to: string, details = {}) => ({
  providerId: "sam",
  start: Date.parse(`2026-11-02T${from}:00-06:00`),
  end: Date.parse(`2026-11-02T${to}:00-06:00`),
  status: "confirmed",
  holdExpiresAt: null,
  ...details,
});
const monday = (details: Partial<OpenHoursInput>) => openHours(input(details))[0]!;

describe("openHours", () => {
  it("lists the coming days on the shop's calendar", () => {
    // 11 in the evening on Monday in Chicago is already Tuesday in UTC.
    const days = openHours(input({ nowMs: Date.parse("2026-11-03T05:00:00Z") }));
    assert.deepEqual(
      days.map((day) => day.date),
      [2, 3, 4, 5, 6, 7, 8].map((day) => `2026-11-0${day}`),
    );
  });

  it("gives every active provider a chair, less what's booked", () => {
    const day = monday({ activeProviders: 2, bookings: [booking("10:00", "11:30")] });
    assert.deepEqual([day.totalMinutes, day.freeMinutes], [960, 870]);
  });

  it("counts only what's left of today", () => {
    const at = (time: string) => Date.parse(`2026-11-02T${time}:00-06:00`);
    const bookings = [booking("12:30", "13:30")];
    const half = monday({ nowMs: at("13:00"), bookings });
    assert.deepEqual([half.totalMinutes, half.freeMinutes], [240, 210]);
    const over = monday({ nowMs: at("18:00") });
    assert.deepEqual([over.totalMinutes, over.freeMinutes, over.closed], [0, 0, false]);
  });

  it("says when a day is closed, and uses 9:00 to 18:00 when it was never set", () => {
    const days = openHours(input({ hours: [hours(1, "09:00", "17:00", true)] }));
    assert.deepEqual([days[0]!.closed, days[0]!.totalMinutes], [true, 0]);
    assert.deepEqual([days[1]!.closed, days[1]!.totalMinutes], [false, 540]);
  });

  it("frees the time of a cancellation, a no-show and an unpaid booking whose hold ran out", () => {
    const expired = new Date(MONDAY_8AM - 1000).toISOString();
    const held = new Date(MONDAY_8AM + 1000).toISOString();
    const free = (details: object) =>
      monday({ bookings: [booking("10:00", "11:00", details)] }).freeMinutes;
    assert.equal(free({ status: "cancelled" }), 480);
    assert.equal(free({ status: "no_show" }), 480);
    assert.equal(free({ status: "pending", holdExpiresAt: expired }), 480);
    assert.equal(free({ status: "pending", holdExpiresAt: held }), 420);
    assert.equal(free({ status: "pending" }), 420);
  });

  it("ignores the part of an appointment outside opening hours", () => {
    const bookings = [booking("08:00", "09:30"), booking("16:30", "19:00")];
    assert.equal(monday({ bookings }).freeMinutes, 420);
  });

  it("never lets three appointments at once take more than the two chairs there are", () => {
    const bookings = [1, 2, 3].map(() => booking("10:00", "11:00"));
    assert.equal(monday({ activeProviders: 2, bookings }).freeMinutes, 840);
  });

  it("has nothing open when nobody is taking bookings", () => {
    const day = monday({ activeProviders: 0 });
    assert.deepEqual([day.totalMinutes, day.freeMinutes], [0, 0]);
  });

  it("knows the day the clocks change is an hour longer or shorter", () => {
    const allNight = [0, 1, 2, 3, 4, 5, 6].map((weekday) => hours(weekday, "00:00", "12:00"));
    const sunday = (nowMs: number) =>
      openHours(input({ hours: allNight, nowMs })).find((day) => day.date.endsWith("-01"));
    assert.equal(sunday(Date.parse("2026-10-31T14:00:00Z"))?.totalMinutes, 13 * 60);
  });
});

describe("what the page says", () => {
  const text = (freeMinutes: number, totalMinutes: number, closed = false) =>
    openText({ date: "2026-11-02", closed, freeMinutes, totalMinutes });

  it("rounds down to half hours, so it never promises more than there is", () => {
    assert.deepEqual([hoursLabel(450), hoursLabel(449), hoursLabel(60)], ["7.5h", "7h", "1h"]);
  });

  it("has words for a day with nothing to fill", () => {
    assert.equal(text(420, 540), "7h open of 9h");
    assert.equal(text(0, 0, true), "Closed");
    assert.equal(text(10, 10), "Closed for the day");
    assert.equal(text(0, 540), "Fully booked");
    assert.equal(text(20, 540), "Less than half an hour open");
  });

  it("names the day first", () => {
    assert.equal(dayName("2026-12-29"), "Tue 29");
  });
});
