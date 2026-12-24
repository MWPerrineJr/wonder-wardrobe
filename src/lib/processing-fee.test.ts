import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  acceptanceCoversCurrentFee,
  PROCESSING_FEE,
  PROCESSING_FEE_LABEL,
  PROCESSING_FEE_TERMS,
  processingFeeCents,
  shopReceivesCents,
} from "./processing-fee.ts";

describe("processingFeeCents", () => {
  it("is 2.9% plus 30 cents of the payment", () => {
    assert.equal(processingFeeCents(5_000), 175);
    assert.equal(processingFeeCents(10_000), 320);
  });

  it("rounds a part of a cent up, so the fee never falls short", () => {
    assert.equal(processingFeeCents(1_001), 60);
  });

  it("stays below the smallest payment the app takes, 50 cents", () => {
    assert.equal(processingFeeCents(50), 32);
  });

  it("is nothing when nothing is paid", () => {
    assert.equal(processingFeeCents(0), 0);
  });
});

describe("what owners are told", () => {
  it("names the rate that is charged", () => {
    assert.equal(PROCESSING_FEE_LABEL, "2.9% + 30¢");
  });

  it("says a shop receives $48.25 of a $50.00 payment", () => {
    assert.equal(shopReceivesCents(5_000), 4_825);
  });

  it("states the cost, who pays it, refunds and the way to avoid it", () => {
    assert.equal(
      PROCESSING_FEE_TERMS.cost,
      "2.9% + 30¢ of each payment, including any tip, comes out of your payout. On a $50.00 payment you receive $48.25. Your client pays $50.00, with nothing added.",
    );
    assert.equal(
      PROCESSING_FEE_TERMS.refunds,
      "If a payment is refunded, even because a client cancelled in time, the fee isn't returned to you.",
    );
    assert.equal(
      PROCESSING_FEE_TERMS.choice,
      "You don't have to use it. Take cash, your own card reader, or Cash App, Venmo or PayPal instead, and we charge no processing fee. Your provider may charge its own.",
    );
  });
});

describe("acceptanceCoversCurrentFee", () => {
  const accepted = {
    rate_basis_points: PROCESSING_FEE.basisPoints,
    fixed_cents: PROCESSING_FEE.fixedCents,
  };

  it("covers the rate the owner accepted, and any lower one", () => {
    assert.equal(acceptanceCoversCurrentFee(accepted), true);
    assert.equal(acceptanceCoversCurrentFee({ rate_basis_points: 350, fixed_cents: 50 }), true);
  });

  it("doesn't cover a rate that has gone up since", () => {
    assert.equal(
      acceptanceCoversCurrentFee({
        ...accepted,
        rate_basis_points: accepted.rate_basis_points - 1,
      }),
      false,
    );
    assert.equal(
      acceptanceCoversCurrentFee({ ...accepted, fixed_cents: accepted.fixed_cents - 1 }),
      false,
    );
  });

  it("is missing until an owner accepts", () => {
    assert.equal(acceptanceCoversCurrentFee(null), false);
  });
});
