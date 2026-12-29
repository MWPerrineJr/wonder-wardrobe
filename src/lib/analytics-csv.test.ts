import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { analyticsCsv, analyticsFileName, type CsvAnalytics } from "./analytics-csv.ts";

const CHICAGO = "America/Chicago";
const time = { minutes: 90, centsPerHour: 7_467 };
const FIGURES: CsvAnalytics = {
  // December 1 to 31, whole days on the shop's clock.
  range: { start: "2026-12-01T06:00:00.000Z", end: "2027-01-01T06:00:00.000Z" },
  services: [
    {
      id: "service:Cut",
      name: "Cut",
      bookings: 4,
      revenueCents: 15_200,
      avgPriceCents: 3_800,
      time,
    },
    {
      id: "products",
      name: "Products",
      bookings: 4,
      revenueCents: 3_200,
      avgPriceCents: 800,
      time: null,
    },
  ],
  products: [{ id: "product:Oil", name: "Oil", sold: 4, cents: 3_200, avgCents: 800 }],
  providers: [
    { id: "sam", name: "Sam", appointments: 4, revenueCents: 18_400, avgTicketCents: 4_600, time },
  ],
};
const rows = (figures: CsvAnalytics) => analyticsCsv(figures, CHICAGO).csv.trimEnd().split("\r\n");

describe("the analytics file", () => {
  it("has a row for each service, product and provider, with the dates in it", () => {
    assert.deepEqual(rows(FIGURES), [
      "From,To,Type,Name,Sold or visits,Sales,Average,Hours booked,Sales per hour",
      "2026-12-01,2026-12-31,Service,Cut,4,152.00,38.00,1.50,74.67",
      "2026-12-01,2026-12-31,Product,Oil,4,32.00,8.00,,",
      "2026-12-01,2026-12-31,Provider,Sam,4,184.00,46.00,1.50,74.67",
    ]);
  });

  it("counts its rows, so an empty one isn't saved", () => {
    assert.equal(analyticsCsv(FIGURES, CHICAGO).count, 3);
    const empty = { ...FIGURES, services: [], products: [], providers: [] };
    assert.equal(analyticsCsv(empty, CHICAGO).count, 0);
  });

  it("keeps a name a spreadsheet would run as a formula as text", () => {
    const [service] = FIGURES.services;
    const risky = { ...FIGURES, services: [{ ...service!, name: "=1+1" }] };
    assert.match(rows(risky)[1]!, /,Service,'=1\+1,/);
  });

  it("is named after its dates on the shop's clock", () => {
    assert.equal(analyticsFileName(FIGURES, CHICAGO), "analytics-2026-12-01-to-2026-12-31.csv");
  });
});
