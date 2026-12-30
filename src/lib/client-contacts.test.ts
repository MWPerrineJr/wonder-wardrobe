import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  contactedLabel,
  contactResults,
  contactResultsText,
  isRecentContact,
  latestContacts,
} from "./client-contacts.ts";

const booking = (id: string, o: Record<string, unknown> = {}) => ({
  id,
  customer_id: "ana",
  customer_name: "Ana Diaz",
  customer_phone: null as string | null,
  source: "online",
  ...o,
});
const contact = (id: string, booking_id: string, contacted_on: string) => ({
  id,
  booking_id,
  contacted_on,
});

describe("isRecentContact", () => {
  const contactedOn = "2026-12-20";

  it("still counts on day 14", () => {
    assert.equal(isRecentContact(contactedOn, "2027-01-03"), true);
  });

  it("no longer counts on day 15", () => {
    assert.equal(isRecentContact(contactedOn, "2027-01-04"), false);
  });
});

describe("latestContacts", () => {
  it("keeps a client's newest contact, whichever of their bookings it points to", () => {
    const latest = latestContacts(
      [booking("new"), booking("old")],
      [contact("second", "new", "2026-12-20"), contact("first", "old", "2026-12-01")],
    );
    assert.deepEqual([...latest], [["ana", { id: "second", contactedOn: "2026-12-20" }]]);
  });

  it("finds a walk-in by phone number, however it was typed", () => {
    const walkIn = { customer_id: "owner", source: "walk_in" };
    const latest = latestContacts(
      [
        booking("a", { ...walkIn, customer_phone: "(210) 555-1002" }),
        booking("b", { ...walkIn, customer_phone: "+1 210 555 1003" }),
      ],
      [contact("c", "b", "2026-12-20")],
    );
    assert.deepEqual([...latest.keys()], ["walkin:2105551003"]);
  });

  it("leads to nobody once the client deleted their account", () => {
    const latest = latestContacts(
      [booking("a", { customer_id: null, customer_name: null })],
      [contact("c", "a", "2026-12-20")],
    );
    assert.equal(latest.size, 0);
  });
});

describe("contactedLabel", () => {
  it("says today, the day, or the day and year for another year", () => {
    assert.equal(contactedLabel("2026-12-30", "2026-12-30"), "Contacted today");
    assert.equal(contactedLabel("2026-12-21", "2026-12-30"), "Contacted Dec 21");
    assert.equal(contactedLabel("2026-12-21", "2027-01-02"), "Contacted Dec 21, 2026");
  });
});

describe("contactResults", () => {
  const timeZone = "America/Chicago";
  const today = "2026-12-30";
  /** The old visit the contact points to. */
  const visit = (o: Record<string, unknown> = {}) => ({
    ...booking("visit", o),
    created_at: "2026-08-01T15:00:00Z",
    status: "completed",
    payment_status: "not_required",
    price_cents: 9000,
  });
  const madeOn = (created_at: string, o: Record<string, unknown> = {}) => ({
    ...visit(),
    id: created_at,
    created_at,
    status: "confirmed",
    price_cents: 4000,
    ...o,
  });
  const contactOn = (contacted_on: string) => ({
    ...contact(contacted_on, "visit", contacted_on),
    created_at: `${contacted_on}T18:00:00Z`,
  });
  const results = (bookings: ReturnType<typeof visit>[], contacts = [contactOn("2026-11-01")]) =>
    contactResults(bookings, contacts, { today, timeZone });
  const nobodyBooked = { clients: 1, booked: 0, worthCents: 0, waiting: 0 };
  const oneBooked = { clients: 1, booked: 1, worthCents: 4000, waiting: 0 };

  it("doesn't count a booking made before the contact, also on the same day", () => {
    assert.deepEqual(results([visit(), madeOn("2026-11-01T17:59:00Z")]), nobodyBooked);
    assert.deepEqual(results([visit(), madeOn("2026-11-01T18:01:00Z")]), oneBooked);
  });

  it("counts day 30 to its end on the shop's clock, and not day 31", () => {
    // December 1 at 23:59 in Chicago, then midnight.
    assert.deepEqual(results([visit(), madeOn("2026-12-02T05:59:00Z")]), oneBooked);
    assert.deepEqual(results([visit(), madeOn("2026-12-02T06:00:00Z")]), nobodyBooked);
  });

  for (const o of [
    { status: "cancelled" },
    { status: "no_show" },
    { status: "pending", payment_status: "awaiting_payment" },
  ]) {
    it(`doesn't count ${Object.values(o).join(", ")}, but does count the next booking`, () => {
      const left = madeOn("2026-11-05T18:00:00Z", { ...o, price_cents: 7000 });
      assert.deepEqual(results([visit(), left]), nobodyBooked);
      assert.deepEqual(results([visit(), left, madeOn("2026-11-06T18:00:00Z")]), oneBooked);
    });
  }

  it("counts a client once, at the price of the first booking after a contact", () => {
    const bookings = [
      madeOn("2026-12-20T18:00:00Z", { price_cents: 8000 }),
      madeOn("2026-11-05T18:00:00Z"),
      visit(),
    ];
    const contacts = [contactOn("2026-12-19"), contactOn("2026-11-01")];
    assert.deepEqual(results(bookings, contacts), oneBooked);
  });

  it("says who still has time: until day 30 of their newest contact", () => {
    const waiting = { ...nobodyBooked, waiting: 1 };
    assert.deepEqual(results([visit()], [contactOn("2026-11-30")]), waiting);
    assert.deepEqual(results([visit()], [contactOn("2026-11-29")]), nobodyBooked);
    assert.deepEqual(
      results([visit()], [contactOn("2026-12-29"), contactOn("2026-11-01")]),
      waiting,
    );
  });

  it("covers the last 90 days", () => {
    const nobody = { clients: 0, booked: 0, worthCents: 0, waiting: 0 };
    assert.deepEqual(results([visit()], [contactOn("2026-10-01")]), nobodyBooked);
    assert.deepEqual(results([visit()], [contactOn("2026-09-30")]), nobody);
  });

  it("finds a walk-in's booking by phone number, and leaves out deleted accounts", () => {
    const walkIn = { customer_id: "owner", source: "walk_in" };
    const bookings = [
      visit({ ...walkIn, customer_phone: "(210) 555-1002" }),
      madeOn("2026-11-05T18:00:00Z", { ...walkIn, customer_phone: "+1 210 555 1002" }),
    ];
    assert.deepEqual(results(bookings), oneBooked);
    assert.equal(results([visit({ customer_id: null })]).clients, 0);
  });
});

describe("contactResultsText", () => {
  const text = (clients: number, booked: number, worth: string, waiting: number) =>
    contactResultsText({ clients, booked, waiting }, worth);

  it("says clients booked after being contacted, never because of it", () => {
    assert.equal(
      text(12, 5, "$310", 3),
      "In the last 90 days you contacted 12 clients. 5 booked within 30 days after that, worth $310 at list prices. 3 more still have time.",
    );
  });

  it("reads right for one client, and when nobody booked", () => {
    assert.equal(
      text(1, 1, "$40.50", 0),
      "In the last 90 days you contacted 1 client. 1 booked within 30 days after that, worth $40.50 at list prices.",
    );
    assert.equal(
      text(1, 0, "$0", 1),
      "In the last 90 days you contacted 1 client. No bookings within 30 days after that yet. 1 still has time.",
    );
    assert.equal(
      text(2, 0, "$0", 0),
      "In the last 90 days you contacted 2 clients. No bookings within 30 days after that.",
    );
  });
});
