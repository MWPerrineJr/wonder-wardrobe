import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { tipBaseCents, tipForPercent } from "./phone-tips.ts";

describe("tipBaseCents", () => {
  it("is the services and products after the discount, before tax and any deposit", () => {
    assert.equal(tipBaseCents({ subtotal_cents: 5_000, discount_cents: 500 }), 4_500);
  });
});

describe("tipForPercent", () => {
  it("is a share of the services and products", () => {
    assert.equal(tipForPercent(4_500, 20), 900);
  });

  it("rounds to a whole cent", () => {
    assert.equal(tipForPercent(3_333, 15), 500);
    assert.equal(tipForPercent(1_001, 25), 250);
  });
});
