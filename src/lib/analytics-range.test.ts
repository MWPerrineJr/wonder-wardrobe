import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { analyticsRange } from "./analytics-range.ts";

const CHICAGO = "America/Chicago";
// 2:00 PM on Tuesday, December 29 in Chicago.
const NOW = new Date("2026-12-29T20:00:00Z");
const range = (from: string, to: string) => analyticsRange({ from, to }, CHICAGO, NOW);
const iso = ({ previousStart, start, end }: ReturnType<typeof analyticsRange>) =>
  [previousStart, start, end].map((moment) => moment.toISOString());

describe("a number of days", () => {
  it("counts back from this moment, and compares with the same length before", () => {
    const week = analyticsRange({ days: 7 }, CHICAGO, NOW);
    assert.deepEqual(iso(week), [
      "2026-12-15T20:00:00.000Z",
      "2026-12-22T20:00:00.000Z",
      "2026-12-29T20:00:00.000Z",
    ]);
  });

  it("counts an average week, so the open hours don't change from day to day", () => {
    assert.deepEqual(analyticsRange({ days: 14 }, CHICAGO, NOW).weekdayCounts, Array(7).fill(2));
  });
});

describe("chosen dates", () => {
  it("cover both days whole on the shop's clock, and compare with the days just before", () => {
    const days = range("2026-12-08", "2026-12-10");
    assert.equal(days.days, 3);
    assert.deepEqual(iso(days), [
      "2026-12-05T06:00:00.000Z",
      "2026-12-08T06:00:00.000Z",
      "2026-12-11T06:00:00.000Z",
    ]);
  });

  it("keep whole days when the clocks change", () => {
    // March 8 has 23 hours and November 1 has 25.
    assert.deepEqual(iso(range("2026-03-08", "2026-03-08")).slice(1), [
      "2026-03-08T06:00:00.000Z",
      "2026-03-09T05:00:00.000Z",
    ]);
    assert.deepEqual(iso(range("2026-11-01", "2026-11-01")).slice(1), [
      "2026-11-01T05:00:00.000Z",
      "2026-11-02T06:00:00.000Z",
    ]);
  });

  it("stop at this moment when they include today", () => {
    assert.equal(range("2026-12-29", "2026-12-29").end.toISOString(), NOW.toISOString());
  });

  it("count how often each weekday is in them", () => {
    // Saturday to the Monday nine days later.
    assert.deepEqual(range("2026-12-05", "2026-12-14").weekdayCounts, [2, 2, 1, 1, 1, 1, 2]);
  });

  it("can be a leap year long, and no longer", () => {
    assert.equal(range("2025-12-29", "2026-12-29").days, 366);
    assert.throws(() => range("2025-12-28", "2026-12-29"), /at most 366 days/);
  });

  it("are refused in the wrong order or after the shop's today", () => {
    assert.throws(() => range("2026-12-10", "2026-12-09"), /first date/);
    assert.throws(() => range("2026-12-29", "2026-12-30"), /after today/);
    // Already December 30 in UTC, but still the 29th at the shop.
    const late = new Date("2026-12-30T03:00:00Z");
    assert.throws(
      () => analyticsRange({ from: "2026-12-30", to: "2026-12-30" }, CHICAGO, late),
      /after today/,
    );
  });
});
