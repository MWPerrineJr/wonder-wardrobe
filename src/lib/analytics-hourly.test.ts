import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { bookedTime, withBookedTime, type TimedAppointment } from "./analytics-hourly.ts";

const NOW = new Date("2026-12-29T20:00:00Z");

const PROVIDER = { provider_id: "sam", provider_name: "Sam" };

type Ticket = TimedAppointment["sales"][number];
const service = (total_cents: number, tax_cents = 0) => ({
  kind: "service",
  total_cents,
  tax_cents,
  ...PROVIDER,
});
const ticket = (details: Partial<Ticket>): Ticket => ({
  kind: "sale",
  items: [],
  ...details,
});
/** An hour and a half yesterday, at a list price of $120. */
const appointment = (details: Partial<TimedAppointment> = {}): TimedAppointment => ({
  status: "completed",
  price_cents: 12_000,
  starts_at: "2026-12-28T16:00:00Z",
  ends_at: "2026-12-28T17:30:00Z",
  sales: [],
  ...details,
});
const timeOf = (...appointments: TimedAppointment[]) =>
  bookedTime(appointments, () => ({ id: "all", name: "All" }), NOW).get("all");

describe("sales per booked hour", () => {
  it("is what the ticket charged for services, without products or tax", () => {
    const sales = [
      ticket({
        items: [
          service(9_900, 900),
          { kind: "product", total_cents: 2_500, tax_cents: 0, ...PROVIDER },
        ],
      }),
    ];
    assert.deepEqual(timeOf(appointment({ sales })), {
      name: "All",
      minutes: 90,
      centsPerHour: 6_000,
    });
  });

  it("counts extras on the ticket for the appointment they were added to", () => {
    const sales = [ticket({ items: [service(9_000), service(3_000)] })];
    assert.equal(timeOf(appointment({ sales }))?.centsPerHour, 8_000);
  });

  it("uses the list price when the appointment isn't checked out, or its sale was voided", () => {
    assert.equal(timeOf(appointment())?.centsPerHour, 8_000);
    const voided = [
      ticket({ items: [service(9_000)] }),
      ticket({ kind: "void", items: [service(-9_000)] }),
    ];
    assert.equal(timeOf(appointment({ sales: voided }))?.centsPerHour, 8_000);
    // Checked out again after the mistake.
    const again = [...voided, ticket({ items: [service(6_000)] })];
    assert.equal(timeOf(appointment({ sales: again }))?.centsPerHour, 4_000);
  });

  it("takes a refund off the money, not off the time", () => {
    const sales = [
      ticket({ items: [service(9_000), service(3_000)] }),
      ticket({ kind: "refund", items: [service(-3_000)] }),
    ];
    assert.deepEqual(timeOf(appointment({ sales })), {
      name: "All",
      minutes: 90,
      centsPerHour: 6_000,
    });
  });

  it("weighs appointments by their time, instead of averaging their rates", () => {
    const short = appointment({ price_cents: 6_000, ends_at: "2026-12-28T16:30:00Z" });
    // $180 in two hours; the average of $120 and $80 per hour would be $100.
    assert.deepEqual(timeOf(appointment(), short), {
      name: "All",
      minutes: 120,
      centsPerHour: 9_000,
    });
  });

  it("leaves out cancellations, no-shows, unpaid holds and what hasn't ended yet", () => {
    const left = ["cancelled", "no_show", "pending"].map((status) => appointment({ status }));
    const underway = appointment({ status: "confirmed", ends_at: "2026-12-29T20:30:00Z" });
    assert.equal(timeOf(...left, underway), undefined);
    assert.equal(timeOf(appointment({ status: "confirmed" }))?.minutes, 90);
  });

  it("keeps each service or provider apart", () => {
    const rows = bookedTime(
      [appointment({ price_cents: 3_000 }), appointment()],
      (a) => ({ id: String(a.price_cents), name: "" }),
      NOW,
    );
    assert.deepEqual([...rows.keys()], ["3000", "12000"]);
  });
});

describe("the time beside the sales", () => {
  const cut = {
    id: "cut",
    name: "Haircut",
    count: 1,
    salesCents: 4_000,
    averageCents: 4_000,
    sharePct: 100,
  };
  const time = new Map([["wax", { name: "Wax", minutes: 90, centsPerHour: 6_000 }]]);

  it("keeps time whose sale was on a day outside the range, as a row with nothing sold", () => {
    const rows = withBookedTime([cut], time);
    assert.deepEqual(
      rows.map((row) => [row.name, row.count, row.salesCents, row.time?.minutes ?? null]),
      [
        ["Haircut", 1, 4_000, null],
        ["Wax", 0, 0, 90],
      ],
    );
  });

  it("doesn't list a row twice when it has both", () => {
    const both = new Map([["cut", { name: "Haircut", minutes: 30, centsPerHour: 8_000 }]]);
    assert.deepEqual(withBookedTime([cut], both), [{ ...cut, time: both.get("cut") }]);
  });
});
