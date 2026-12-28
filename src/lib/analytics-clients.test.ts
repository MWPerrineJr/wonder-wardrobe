import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { clientMix, returningVisits, type Visit } from "./analytics-clients.ts";

const OWNER = "owner";
const visit = (details: Partial<Visit>): Visit => ({
  id: "booking",
  customer_id: "ana",
  customer_name: "Ana",
  customer_phone: null,
  source: "online",
  status: "completed",
  price_cents: 4_000,
  ...details,
});
const walkIn = (name: string, phone: string): Visit =>
  visit({ customer_id: OWNER, customer_name: name, customer_phone: phone, source: "walk_in" });

describe("clientMix", () => {
  it("counts walk-ins by phone number, not as the owner", () => {
    const mix = clientMix([walkIn("Ava", "210-555-1001"), walkIn("Liam", "210-555-1002")], []);
    assert.deepEqual([mix.newCustomers, mix.returningCustomers], [2, 0]);
    assert.deepEqual(mix.topRepeat, []);
    assert.equal(mix.repeatCustomers, 0);
  });

  it("knows a walk-in who comes back, however the number was typed", () => {
    const mix = clientMix([walkIn("Ava", "+1 (210) 555-1001")], [walkIn("Ava", "210.555.1001")]);
    assert.deepEqual([mix.newCustomers, mix.returningCustomers], [0, 1]);
  });

  it("calls a client returning after a visit before the range, or two in it", () => {
    const mix = clientMix(
      [
        visit({}),
        visit({ customer_id: "ben", customer_name: "Ben" }),
        visit({ customer_id: "ben", customer_name: "Ben", status: "confirmed" }),
        visit({ customer_id: "cy" }),
      ],
      [visit({})],
    );
    assert.deepEqual([mix.newCustomers, mix.returningCustomers], [1, 2]);
    assert.equal(Math.round(mix.returningSharePct), 67);
    assert.deepEqual(mix.topRepeat, [{ name: "Ben", visits: 2, revenueCents: 8_000 }]);
  });

  it("counts everyone who came more than once, not only the top of the list", () => {
    const names = ["a", "b", "c", "d", "e", "f"];
    const twice = [...names, ...names].map((customer_id) => visit({ customer_id }));
    const mix = clientMix([...twice, visit({})], [visit({})]);
    assert.equal(mix.repeatCustomers, 6);
    assert.equal(mix.topRepeat.length, 5);
  });

  it("doesn't count a cancellation or no-show as a visit, before or in the range", () => {
    for (const status of ["cancelled", "no_show"]) {
      assert.equal(clientMix([visit({})], [visit({ status })]).returningCustomers, 0, status);
      const mix = clientMix([visit({}), visit({ status })], []);
      assert.deepEqual([mix.newCustomers, mix.returningCustomers], [1, 0], status);
      assert.equal(clientMix([visit({ status })], []).newCustomers, 0, status);
    }
  });

  it("counts each visit of deleted accounts as a separate new client", () => {
    const gone = { customer_id: null, customer_name: null };
    const mix = clientMix([visit({ ...gone, id: "1" }), visit({ ...gone, id: "2" })], []);
    assert.deepEqual([mix.newCustomers, mix.returningCustomers], [2, 0]);
  });
});

describe("returningVisits", () => {
  it("marks the visits of someone seen before, in order", () => {
    const visits = [
      visit({ id: "1" }),
      visit({ id: "2", customer_id: "ben", status: "no_show" }),
      visit({ id: "3", customer_id: "ben" }),
      visit({ id: "4" }),
    ];
    assert.deepEqual([...returningVisits(visits, [])], ["4"]);
    assert.deepEqual([...returningVisits(visits, [visit({ customer_id: "ben" })])], ["3", "4"]);
  });
});
