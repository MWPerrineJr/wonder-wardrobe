import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { formatMoney, money } from "./money.ts";
import { signedMoney } from "./sale-labels.ts";

describe("amounts of money", () => {
  it("have a comma from a thousand dollars up", () => {
    assert.equal(formatMoney(99_999), "$999.99");
    assert.equal(formatMoney(100_000), "$1,000.00");
    assert.equal(formatMoney(3_590_040), "$35,900.40");
    assert.equal(formatMoney(123_456_789), "$1,234,567.89");
  });

  it("have a comma below zero too", () => {
    assert.equal(signedMoney(-1_746_232), "-$17,462.32");
  });

  it("have no minus sign at zero, also when nothing is taken off", () => {
    assert.equal(signedMoney(-0), "$0.00");
    assert.equal(money(-0), "$0");
  });

  it("show cents in the short form only when there are any", () => {
    assert.equal(money(52_168_000), "$521,680");
    assert.equal(money(104_050), "$1,040.50");
    assert.equal(money(3_450), "$34.50");
    assert.equal(money(0), "$0");
  });
});
