import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { SavedHours } from "./analytics-capacity.ts";
import { hourFullness } from "./analytics-fullness.ts";
import { toInstant } from "./booking-time.ts";

const ZONE = "America/Chicago";
const ONCE = Array<number>(7).fill(1);
const TUESDAY = "2026-12-01";

/** Open on one weekday only. */
const openOn = (weekday: number, open: string, close: string): SavedHours[] =>
  [0, 1, 2, 3, 4, 5, 6].map((day) => ({
    weekday: day,
    open_time: `${open}:00`,
    close_time: `${close}:00`,
    is_closed: day !== weekday,
  }));

const at = (date: string, time: string, minutes: number) => {
  const start = toInstant(date, time, ZONE);
  return {
    starts_at: start.toISOString(),
    ends_at: new Date(start.getTime() + minutes * 60_000).toISOString(),
  };
};

const fullness = (input: Partial<Parameters<typeof hourFullness>[0]>) =>
  hourFullness({
    appointments: [],
    hours: openOn(2, "09:00", "17:00"),
    weekdayCounts: ONCE,
    providers: 1,
    timeZone: ZONE,
    ...input,
  });

/** Only the hours with something in them, such as { "2-13": 50 }. */
const booked = ({ hours }: ReturnType<typeof hourFullness>) =>
  Object.fromEntries(
    hours.filter((h) => h.fullPct > 0).map((h) => [`${h.weekday}-${h.hour}`, h.fullPct]),
  );

describe("hourFullness", () => {
  it("counts an appointment in every hour it covers", () => {
    const appointments = [at(TUESDAY, "13:30", 90)];
    assert.deepEqual(booked(fullness({ appointments })), { "2-13": 50, "2-14": 100 });
    assert.deepEqual(booked(fullness({ appointments, providers: 2 })), { "2-13": 25, "2-14": 50 });
  });

  it("has a row for each opening hour, also those with nothing booked", () => {
    const { hours } = fullness({});
    assert.deepEqual(
      hours.map((h) => [h.weekday, h.hour, h.fullPct, h.openMinutes]),
      [9, 10, 11, 12, 13, 14, 15, 16].map((hour) => [2, hour, 0, 60]),
    );
  });

  it("divides by how often the weekday is in the dates", () => {
    const appointments = [at(TUESDAY, "09:00", 60)];
    const weekdayCounts = [4, 4, 5, 4, 4, 4, 4];
    assert.deepEqual(booked(fullness({ appointments, weekdayCounts })), { "2-9": 20 });
    // A weekday that isn't in the dates has no open time to fill.
    assert.deepEqual(fullness({ weekdayCounts: [1, 1, 0, 1, 1, 1, 1] }).hours, []);
  });

  it("counts only the open part of an hour, and the rest as outside", () => {
    const result = fullness({
      hours: openOn(2, "09:30", "17:00"),
      appointments: [at(TUESDAY, "09:00", 45)],
    });
    assert.deepEqual(booked(result), { "2-9": 50 });
    assert.equal(result.outsideMinutes, 30);
  });

  it("keeps time booked on a closed day out of the hours", () => {
    const result = fullness({ appointments: [at("2026-12-02", "10:00", 60)] });
    assert.deepEqual(booked(result), {});
    assert.equal(result.outsideMinutes, 60);
  });

  it("uses the shop's clock on the day the clocks go back", () => {
    // Sunday, November 1, 2026. 9:00 there is an hour later in UTC than the day before.
    const hours = openOn(0, "00:00", "17:00");
    assert.deepEqual(booked(fullness({ hours, appointments: [at("2026-11-01", "09:00", 60)] })), {
      "0-9": 100,
    });
    // From 0:30, two real hours end at 1:30, and 1 o'clock comes twice.
    const across = fullness({ hours, appointments: [at("2026-11-01", "00:30", 120)] });
    assert.deepEqual(booked(across), { "0-0": 50, "0-1": 100 });
  });

  it("follows a zone that is half an hour off", () => {
    const start = toInstant(TUESDAY, "13:30", "Asia/Kolkata");
    const appointments = [
      { starts_at: start.toISOString(), ends_at: new Date(+start + 3_600_000).toISOString() },
    ];
    assert.deepEqual(booked(fullness({ appointments, timeZone: "Asia/Kolkata" })), {
      "2-13": 50,
      "2-14": 50,
    });
  });

  it("follows an appointment past midnight into the next weekday", () => {
    const hours = openOn(3, "00:00", "02:00");
    const result = fullness({ hours, appointments: [at(TUESDAY, "23:30", 60)] });
    assert.deepEqual(booked(result), { "3-0": 50 });
    assert.equal(result.outsideMinutes, 30);
  });

  it("never goes above 100%, and counts one chair when no provider is active", () => {
    const appointments = [at(TUESDAY, "09:00", 60), at(TUESDAY, "09:00", 60)];
    assert.deepEqual(booked(fullness({ appointments, providers: 0 })), { "2-9": 100 });
  });

  it("adds up to the time booked", () => {
    const appointments = [at(TUESDAY, "09:15", 100), at(TUESDAY, "12:00", 35)];
    const { hours } = fullness({ appointments });
    const minutes = hours.reduce((total, h) => total + (h.fullPct / 100) * 60, 0);
    assert.equal(Math.round(minutes), 135);
  });
});
