import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { dayTotals } from "./day-totals.ts";
import { monthTotals } from "./month-totals.ts";

/** The plan's example month. */
const MONEY = {
  receivedCents: 420_000,
  taxCents: 11_000,
  tipsCents: 38_000,
  processingFeesCents: 2_600,
};
const EXPENSES = [{ amount_cents: 150_000 }, { amount_cents: 14_000 }];
const NO_MONEY = { receivedCents: 0, taxCents: 0, tipsCents: 0, processingFeesCents: 0 };

describe("monthTotals", () => {
  it("takes tax, tips, fees and expenses off the money received", () => {
    assert.deepEqual(monthTotals(MONEY, EXPENSES), {
      ...MONEY,
      expensesCents: 164_000,
      profitCents: 204_400,
      profitPlusTipsCents: 242_400,
    });
  });

  it("shows a loss as less than zero", () => {
    const totals = monthTotals(NO_MONEY, [{ amount_cents: 150_000 }]);
    assert.equal(totals.profitCents, -150_000);
    assert.equal(totals.profitPlusTipsCents, -150_000);
  });

  it("is all zeros for a month with nothing in it", () => {
    const totals = monthTotals(NO_MONEY, []);
    assert.equal(totals.expensesCents, 0);
    assert.equal(totals.profitCents, 0);
  });

  it("leaves no profit from a sale refunded in full, tax and tip included", () => {
    const sale = {
      kind: "sale",
      due_cents: 6_949,
      tax_cents: 149,
      tip_cents: 1_000,
      tip_provider_id: null,
      tip_provider_name: null,
      items: [],
      payments: [{ method: "cash", amount_cents: 6_949 }],
    };
    const refund = {
      ...sale,
      kind: "refund",
      due_cents: -6_949,
      tax_cents: -149,
      tip_cents: -1_000,
      payments: [{ method: "cash", amount_cents: -6_949 }],
    };
    assert.equal(monthTotals(dayTotals([sale], []), []).profitCents, 5_800);
    assert.equal(monthTotals(dayTotals([sale, refund], []), []).profitCents, 0);
  });
});
