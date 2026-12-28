import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { bookedSales } from "./analytics-sales.ts";

const booking = (status: string, price_cents = 4_000, service_id = "cut") => ({
  status,
  price_cents,
  service_id,
});

describe("bookedSales", () => {
  it("averages only what was booked, so sales divided by count is the average", () => {
    const rows = bookedSales(
      [
        booking("completed"),
        booking("confirmed", 5_000),
        booking("cancelled"),
        booking("no_show"),
        booking("pending"),
      ],
      (b) => b.service_id,
    );
    assert.deepEqual(rows, [
      { id: "cut", count: 2, salesCents: 9_000, averageCents: 4_500, sharePct: 100 },
    ]);
  });

  it("puts the highest sales first, and leaves out what was only cancelled", () => {
    const rows = bookedSales(
      [
        booking("completed", 1_000),
        booking("completed", 3_000, "color"),
        booking("cancelled", 1, "wax"),
      ],
      (b) => b.service_id,
    );
    assert.deepEqual(
      rows.map((row) => [row.id, row.sharePct]),
      [
        ["color", 75],
        ["cut", 25],
      ],
    );
  });

  it("has no share to give when everything was free", () => {
    assert.equal(bookedSales([booking("completed", 0)], (b) => b.service_id)[0]?.sharePct, 0);
  });
});
