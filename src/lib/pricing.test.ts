import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { barbersLabel, billedBarbers, cycleForPriceId, planPriceLabel } from "./pricing.ts";

describe("billedBarbers", () => {
  it("counts the people taking bookings", () => {
    assert.equal(billedBarbers(1), 1);
    assert.equal(billedBarbers(3), 3);
  });

  it("never bills for fewer than one", () => {
    assert.equal(billedBarbers(0), 1);
  });
});

describe("planPriceLabel", () => {
  it("multiplies the price by the barbers", () => {
    assert.equal(planPriceLabel("monthly", 1), "$120 / month");
    assert.equal(planPriceLabel("monthly", 3), "$360 / month");
    assert.equal(planPriceLabel("yearly", 1), "$1,000 / year");
    assert.equal(planPriceLabel("yearly", 3), "$3,000 / year");
  });
});

describe("barbersLabel", () => {
  it("says one barber or several", () => {
    assert.equal(barbersLabel(1), "1 barber");
    assert.equal(barbersLabel(2), "2 barbers");
  });
});

describe("cycleForPriceId", () => {
  it("knows the two prices", () => {
    assert.equal(cycleForPriceId("analytics_monthly"), "monthly");
    assert.equal(cycleForPriceId("analytics_yearly"), "yearly");
  });

  it("knows no other price, the old plans included", () => {
    for (const id of [null, "", "analytics_team_monthly", "analytics_enterprise_yearly", "x"])
      assert.equal(cycleForPriceId(id), null, String(id));
  });
});
