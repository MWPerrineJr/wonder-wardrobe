import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { returnByMonth, type ReturnVisit } from "./analytics-return.ts";

const CHICAGO = "America/Chicago";
// December 29 at the shop.
const NOW = new Date("2026-12-29T20:00:00Z");

/** Noon at the shop, or an hour off it when the clocks have changed. */
const visit = (date: string, details: Partial<ReturnVisit> = {}): ReturnVisit => ({
  customer_id: "ana",
  customer_name: "Ana",
  customer_phone: null,
  source: "online",
  status: "completed",
  starts_at: `${date}T18:00:00Z`,
  ...details,
});
const months = (...visits: ReturnVisit[]) => returnByMonth(visits, CHICAGO, NOW);
const september = { month: "2026-09", newClients: 1, decided: 1 };

describe("new clients who come back", () => {
  it("counts a visit up to 60 days after the first, and not on day 61", () => {
    assert.deepEqual(months(visit("2026-09-01"), visit("2026-10-31")), [
      { ...september, returned: 1 },
    ]);
    assert.deepEqual(months(visit("2026-09-01"), visit("2026-11-01")), [
      { ...september, returned: 0 },
    ]);
  });

  it("doesn't call two appointments on one day coming back", () => {
    const sameDay = visit("2026-09-01", { starts_at: "2026-09-01T21:00:00Z" });
    assert.deepEqual(months(visit("2026-09-01"), sameDay), [{ ...september, returned: 0 }]);
  });

  it("counts neither a cancellation, a no-show nor a visit still to come", () => {
    for (const status of ["cancelled", "no_show"]) {
      const missed = visit("2026-09-20", { status });
      assert.equal(months(visit("2026-09-01"), missed)[0]?.returned, 0);
    }
    const early = { month: "2026-12", newClients: 1, decided: 0, returned: 0 };
    assert.deepEqual(months(visit("2026-12-20"), visit("2027-01-05")), [early]);
    // Someone who only cancelled never came, so they aren't new either.
    assert.deepEqual(months(visit("2026-09-01", { status: "cancelled" })), []);
  });

  it("leaves someone undecided until their 60 days are over, also when they're back already", () => {
    // October 30 plus 60 days is today; October 29 plus 60 was yesterday.
    const undecided = { month: "2026-10", newClients: 1, decided: 0, returned: 0 };
    assert.deepEqual(months(visit("2026-10-30"), visit("2026-11-20")), [undecided]);
    assert.deepEqual(months(visit("2026-10-29"), visit("2026-11-20")), [
      { ...undecided, decided: 1, returned: 1 },
    ]);
  });

  it("uses the month of the first visit on the shop's clock, whatever the order", () => {
    // 11:30 PM on September 30 at the shop.
    const lateEvening = visit("", { starts_at: "2026-10-01T04:30:00Z" });
    assert.deepEqual(months(visit("2026-10-20"), lateEvening), [{ ...september, returned: 1 }]);
  });

  it("tells walk-ins apart by phone number, and leaves deleted accounts out", () => {
    const walkIn = (date: string, customer_phone: string) =>
      visit(date, { customer_id: "owner", source: "walk_in", customer_phone });
    assert.deepEqual(
      months(
        walkIn("2026-09-01", "(210) 555-1001"),
        walkIn("2026-09-02", "210-555-1002"),
        walkIn("2026-09-20", "+1 210 555 1001"),
        visit("2026-09-03", { customer_id: null }),
      ),
      [{ month: "2026-09", newClients: 2, decided: 2, returned: 1 }],
    );
  });

  it("shows the last 12 months, newest first, and knows who came before them", () => {
    const client = (customer_id: string, date: string) => visit(date, { customer_id });
    const rows = months(
      client("old", "2025-12-31"),
      client("old", "2026-02-10"),
      client("first", "2026-01-01"),
      client("last", "2026-12-01"),
    );
    assert.deepEqual(
      rows.map((row) => [row.month, row.newClients]),
      [
        ["2026-12", 1],
        ["2026-01", 1],
      ],
    );
  });
});
