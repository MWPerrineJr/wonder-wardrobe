import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { bucketKey, bucketKeys, bucketLabel, shopWeekdayAndHour } from "./analytics-buckets.ts";

const CHICAGO = "America/Chicago";
// 11:30 PM on Saturday, October 31 in Chicago; already Sunday, November 1 in UTC.
const SATURDAY_NIGHT = "2026-11-01T04:30:00Z";

describe("analytics on the shop's clock", () => {
  it("counts an evening appointment on the shop's day, not the next one", () => {
    assert.equal(bucketKey(SATURDAY_NIGHT, "day", CHICAGO), "2026-10-31");
    assert.equal(bucketKey(SATURDAY_NIGHT, "week", CHICAGO), "2026-10-26");
    assert.equal(bucketKey(SATURDAY_NIGHT, "month", CHICAGO), "2026-10-01");
  });

  it("starts weeks on Monday", () => {
    assert.equal(bucketKey("2026-11-02T18:00:00Z", "week", CHICAGO), "2026-11-02");
    assert.equal(bucketKey("2026-11-08T18:00:00Z", "week", CHICAGO), "2026-11-02");
  });

  it("reads the hour at the shop on both sides of a clock change", () => {
    assert.deepEqual(shopWeekdayAndHour("2026-10-31T14:00:00Z", CHICAGO), { weekday: 6, hour: 9 });
    assert.deepEqual(shopWeekdayAndHour("2026-11-02T15:00:00Z", CHICAGO), { weekday: 1, hour: 9 });
  });

  it("calls midnight hour 0", () => {
    assert.deepEqual(shopWeekdayAndHour("2026-11-03T06:15:00Z", CHICAGO), { weekday: 2, hour: 0 });
  });

  it("lists every bucket once, up to the shop's today", () => {
    const start = new Date("2026-10-31T12:00:00Z");
    const end = new Date("2026-11-03T04:00:00Z"); // still November 2 in Chicago
    assert.deepEqual(bucketKeys(start, end, "day", CHICAGO), [
      "2026-10-31",
      "2026-11-01",
      "2026-11-02",
    ]);
    assert.deepEqual(bucketKeys(start, end, "week", CHICAGO), ["2026-10-26", "2026-11-02"]);
    assert.deepEqual(bucketKeys(start, end, "month", CHICAGO), ["2026-10-01", "2026-11-01"]);
  });

  it("labels a bucket with its own date", () => {
    assert.equal(bucketLabel("2026-10-31", "day"), "Oct 31");
    assert.equal(bucketLabel("2026-10-01", "month"), "Oct 2026");
  });
});
