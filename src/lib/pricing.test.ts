import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { cycleForPriceId, planPriceLabel } from "./pricing.ts";

describe("planPriceLabel", () => {
  it("is the same for every shop", () => {
    assert.equal(planPriceLabel("monthly"), "$120 / month");
    assert.equal(planPriceLabel("yearly"), "$1,000 / year");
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
