import assert from "node:assert/strict";
import { test } from "node:test";

import { addMonths, lastDayOf, monthName, monthOf } from "./months.ts";

test("monthOf takes the month from a date", () => {
  assert.equal(monthOf("2026-12-31"), "2026-12");
});

test("addMonths crosses a year in both directions", () => {
  assert.equal(addMonths("2026-12", 1), "2027-01");
  assert.equal(addMonths("2026-01", -1), "2025-12");
  assert.equal(addMonths("2026-03", -14), "2025-01");
});

test("lastDayOf knows short months and leap years", () => {
  assert.equal(lastDayOf("2026-02"), "2026-02-28");
  assert.equal(lastDayOf("2028-02"), "2028-02-29");
  assert.equal(lastDayOf("2026-12"), "2026-12-31");
});

test("monthName is the same wherever the reader is", () => {
  assert.equal(monthName("2026-12"), "December 2026");
});
