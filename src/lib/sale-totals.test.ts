import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  isPaidInCash,
  paymentsMatch,
  saleTotals,
  splitCents,
  type SaleSettings,
  type Ticket,
} from "./sale-totals.ts";

const HAIRCUT = { kind: "service", unitPriceCents: 5_000, quantity: 1 } as const;
const BEARD_OIL = { kind: "product", unitPriceCents: 1_800, quantity: 1 } as const;

const SETTINGS: SaleSettings = {
  taxRateThousandths: 8_250,
  taxServices: false,
  taxProducts: true,
  cashDiscountBasisPoints: 0,
};

function ticket(changes: Partial<Ticket> = {}): Ticket {
  return {
    lines: [HAIRCUT, BEARD_OIL],
    discountCents: 0,
    tipCents: 0,
    depositCents: 0,
    paidInCash: false,
    ...changes,
  };
}

describe("saleTotals", () => {
  it("comes to $66.99 for the design's example", () => {
    const totals = saleTotals(ticket({ tipCents: 1_000, depositCents: 1_250 }), SETTINGS);
    assert.equal(totals.subtotalCents, 6_800);
    assert.equal(totals.taxCents, 149);
    assert.equal(totals.totalCents, 7_949);
    assert.equal(totals.dueCents, 6_699);
  });

  it("taxes only the kinds of line the owner chose", () => {
    const both = { ...SETTINGS, taxServices: true };
    assert.equal(saleTotals(ticket(), both).taxCents, 561);
    assert.equal(saleTotals(ticket(), { ...both, taxProducts: false }).taxCents, 413);
    assert.equal(saleTotals(ticket(), { ...SETTINGS, taxRateThousandths: 0 }).taxCents, 0);
  });

  it("keeps a rate with three decimals, such as 8.875%", () => {
    const newYork = { ...SETTINGS, taxRateThousandths: 8_875 };
    const lines = [{ ...BEARD_OIL, unitPriceCents: 100_000 }];
    assert.equal(saleTotals(ticket({ lines }), newYork).taxCents, 8_875);
  });

  it("counts the quantity", () => {
    const lines = [{ ...BEARD_OIL, quantity: 3 }];
    assert.equal(saleTotals(ticket({ lines }), SETTINGS).subtotalCents, 5_400);
  });

  it("takes tax after the discount, shared between the lines by price", () => {
    const totals = saleTotals(ticket({ discountCents: 680 }), SETTINGS);
    assert.deepEqual(
      totals.lines.map((line) => line.discountCents),
      [500, 180],
    );
    // 8.25% of the $16.20 left on the product.
    assert.equal(totals.taxCents, 134);
    assert.equal(totals.totalCents, 6_800 - 680 + 134);
  });

  it("never taxes the tip or the deposit", () => {
    const plain = saleTotals(ticket(), SETTINGS);
    const withBoth = saleTotals(ticket({ tipCents: 2_000, depositCents: 1_000 }), SETTINGS);
    assert.equal(withBoth.taxCents, plain.taxCents);
  });

  it("makes the lines, tax and tip add up to the total", () => {
    const lines = [HAIRCUT, BEARD_OIL, { ...BEARD_OIL, unitPriceCents: 333, quantity: 7 }];
    const settings = { ...SETTINGS, taxServices: true, cashDiscountBasisPoints: 375 };
    const totals = saleTotals(
      ticket({ lines, discountCents: 101, tipCents: 777, paidInCash: true }),
      settings,
    );
    const lineSum = totals.lines.reduce((sum, line) => sum + line.totalCents, 0);
    assert.equal(lineSum + 777, totals.totalCents);
  });
});

describe("the cash discount", () => {
  const settings = { ...SETTINGS, cashDiscountBasisPoints: 400 };

  it("is off the services and products less the deposit, not the tip", () => {
    const cash = ticket({ depositCents: 1_250, tipCents: 1_000, paidInCash: true });
    // 4% of $68.00 - $12.50.
    assert.equal(saleTotals(cash, settings).cashDiscountCents, 222);
  });

  it("comes after the owner's own discount", () => {
    const cash = ticket({ discountCents: 1_800, paidInCash: true });
    assert.equal(saleTotals(cash, settings).cashDiscountCents, 200);
  });

  it("isn't given when any of it is paid another way", () => {
    assert.equal(saleTotals(ticket(), settings).cashDiscountCents, 0);
  });

  it("is never negative when the deposit covers everything", () => {
    const cash = ticket({ depositCents: 9_000, paidInCash: true });
    assert.equal(saleTotals(cash, settings).cashDiscountCents, 0);
  });
});

describe("tickets that can't be saved", () => {
  it("refuses a discount larger than the services and products", () => {
    assert.throws(() => saleTotals(ticket({ discountCents: 6_801 }), SETTINGS), {
      message: "The discount is more than the services and products.",
    });
  });

  it("shows a deposit larger than the total as less than nothing to pay", () => {
    const totals = saleTotals(ticket({ discountCents: 6_000, depositCents: 5_000 }), SETTINGS);
    assert.ok(totals.dueCents < 0);
  });
});

describe("splitCents", () => {
  it("shares every cent, the spare ones to the largest remainders", () => {
    assert.deepEqual(splitCents(100, [1, 1, 1]), [34, 33, 33]);
    assert.deepEqual(splitCents(5, [1, 8]), [1, 4]);
  });

  it("gives nothing when there is nothing to share it by", () => {
    assert.deepEqual(splitCents(0, [0, 0]), [0, 0]);
  });
});

describe("split payments", () => {
  const cash = { method: "cash", amountCents: 4_000 } as const;
  const card = { method: "own_card", amountCents: 2_699 } as const;

  it("must add up to exactly what's due", () => {
    assert.equal(paymentsMatch([cash, card], 6_699), true);
    assert.equal(paymentsMatch([cash, card], 6_700), false);
    assert.equal(paymentsMatch([], 0), true);
  });

  it("count as paid in cash only when all of it is", () => {
    assert.equal(isPaidInCash([cash]), true);
    assert.equal(isPaidInCash([cash, card]), false);
    assert.equal(isPaidInCash([]), false);
  });
});
