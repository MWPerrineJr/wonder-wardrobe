import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  addDays,
  DEFAULT_TIME_ZONE,
  formatShopTime,
  isTimeZone,
  toInstant,
  toShopDate,
  zoneName,
} from "./booking-time.ts";

const NEW_YORK = "America/New_York";

describe("toInstant", () => {
  it("uses the shop's offset on the day of the appointment", () => {
    const winter = toInstant("2026-01-15", "09:00", NEW_YORK);
    assert.equal(winter.toISOString(), "2026-01-15T14:00:00.000Z");

    const summer = toInstant("2026-07-15", "09:00", NEW_YORK);
    assert.equal(summer.toISOString(), "2026-07-15T13:00:00.000Z");
  });

  it("is right on the mornings the clocks change", () => {
    assert.equal(
      toInstant("2026-03-08", "09:00", NEW_YORK).toISOString(),
      "2026-03-08T13:00:00.000Z",
    );
    assert.equal(
      toInstant("2026-11-01", "09:00", NEW_YORK).toISOString(),
      "2026-11-01T14:00:00.000Z",
    );
  });

  it("moves a time skipped in spring forward by the skipped hour", () => {
    assert.equal(
      toInstant("2026-03-08", "02:30", NEW_YORK).toISOString(),
      "2026-03-08T07:30:00.000Z", // 3:30 AM EDT
    );
  });

  it("takes the first of a time repeated in autumn", () => {
    assert.equal(
      toInstant("2026-11-01", "01:30", NEW_YORK).toISOString(),
      "2026-11-01T05:30:00.000Z", // 1:30 AM EDT, not EST
    );
  });

  it("handles zones ahead of UTC and with part-hour offsets", () => {
    assert.equal(
      toInstant("2026-05-01", "09:00", "Asia/Kolkata").toISOString(),
      "2026-05-01T03:30:00.000Z",
    );
    assert.equal(toInstant("2026-05-01", "09:00", "UTC").toISOString(), "2026-05-01T09:00:00.000Z");
  });
});

describe("toShopDate", () => {
  it("gives the calendar date at the shop, not in UTC", () => {
    assert.equal(toShopDate("2026-01-16T03:00:00Z", NEW_YORK), "2026-01-15");
    assert.equal(toShopDate("2026-01-15T20:00:00Z", "Asia/Kolkata"), "2026-01-16");
  });
});

describe("the shop's clock, which is kept once worked out", () => {
  const clock = (instant: string, timeZone: string) =>
    new Date(instant).toLocaleDateString("en-CA", { timeZone });

  it("changes on the exact minute, even one that isn't on a quarter of an hour", () => {
    // Newfoundland's clocks went back at 12:01 AM, to 11:01 PM the day before.
    const dates = ["02:30", "02:31"].map((time) =>
      toShopDate(`2010-11-07T${time}:00Z`, "America/St_Johns"),
    );
    assert.deepEqual(dates, ["2010-11-07", "2010-11-06"]);
  });

  it("isn't mixed up between zones, or by offsets of a quarter of an hour", () => {
    for (const timeZone of [
      "Asia/Kathmandu",
      DEFAULT_TIME_ZONE,
      "Australia/Lord_Howe",
      "Asia/Kathmandu",
    ]) {
      for (let quarter = 0; quarter < 96; quarter += 1) {
        const instant = new Date(Date.UTC(2026, 3, 4, 0, quarter * 15, 59)).toISOString();
        assert.equal(toShopDate(instant, timeZone), clock(instant, timeZone));
      }
    }
  });
});

describe("addDays", () => {
  it("crosses month ends and clock changes", () => {
    assert.equal(addDays("2026-02-28", 1), "2026-03-01");
    assert.equal(addDays("2026-03-08", 1), "2026-03-09");
    assert.equal(addDays("2026-01-01", -1), "2025-12-31");
  });
});

describe("formatShopTime", () => {
  it("shows the shop's clock wherever the reader is", () => {
    const text = formatShopTime("2026-01-15T14:00:00Z", NEW_YORK, {
      hour: "numeric",
      minute: "2-digit",
      timeZoneName: "short",
    });
    assert.match(text, /^9:00\sAM EST$/);
  });
});

describe("zoneName", () => {
  it("is what people call the zone, all year round", () => {
    assert.equal(zoneName("America/Chicago"), "Central Time");
    assert.equal(zoneName("America/Phoenix"), "Mountain Standard Time");
  });
});

describe("isTimeZone", () => {
  it("accepts real zones and refuses anything else", () => {
    assert.equal(isTimeZone(DEFAULT_TIME_ZONE), true);
    assert.equal(isTimeZone("Asia/Kolkata"), true);
    assert.equal(isTimeZone("America/Nowhere"), false);
    assert.equal(isTimeZone(""), false);
  });
});
