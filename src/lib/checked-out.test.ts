import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { isCheckedOut, isMissingSale } from "./checked-out.ts";

const SALE = { kind: "sale" };
const VOID = { kind: "void" };
const REFUND = { kind: "refund" };

describe("isCheckedOut", () => {
  it("is true while one sale isn't voided", () => {
    assert.equal(isCheckedOut([]), false);
    assert.equal(isCheckedOut([SALE]), true);
    assert.equal(isCheckedOut([SALE, REFUND]), true);
    assert.equal(isCheckedOut([SALE, VOID]), false);
    assert.equal(isCheckedOut([SALE, VOID, SALE]), true);
  });
});

describe("isMissingSale", () => {
  const booking = { price_cents: 4_000, amount_paid_cents: 1_250, sales: [] };

  it("counts an appointment with money still to record", () => {
    assert.equal(isMissingSale(booking), true);
    assert.equal(isMissingSale({ ...booking, sales: [SALE, VOID] }), true);
  });

  it("leaves out one that is checked out, paid in full online, or free", () => {
    assert.equal(isMissingSale({ ...booking, sales: [SALE] }), false);
    assert.equal(isMissingSale({ ...booking, amount_paid_cents: 4_000 }), false);
    assert.equal(isMissingSale({ ...booking, price_cents: 0, amount_paid_cents: 0 }), false);
  });
});
