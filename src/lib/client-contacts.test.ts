import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { contactedLabel, isRecentContact, latestContacts } from "./client-contacts.ts";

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
