import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { dayTotals, type DayEntry, type OnlineBooking } from "./day-totals.ts";

const SAM = { provider_id: "sam", provider_name: "Sam" };
const SHOP = { provider_id: null, provider_name: null };

/** The design's example: $66.99 at the counter after a $12.50 online deposit. */
const SALE: DayEntry = {
  kind: "sale",
  due_cents: 6_699,
  tax_cents: 149,
  tip_cents: 1_000,
  tip_provider_id: "sam",
  tip_provider_name: "Sam",
  items: [
    { ...SAM, kind: "service", total_cents: 5_000, tax_cents: 0 },
    { ...SHOP, kind: "product", total_cents: 1_949, tax_cents: 149 },
  ],
  payments: [
    { method: "cash", amount_cents: 2_000 },
    { method: "own_card", amount_cents: 4_699 },
  ],
};

const OIL_REFUND: DayEntry = {
  kind: "refund",
  due_cents: -1_949,
  tax_cents: -149,
  tip_cents: 0,
  tip_provider_id: "sam",
  tip_provider_name: "Sam",
  items: [{ ...SHOP, kind: "product", total_cents: -1_949, tax_cents: -149 }],
  payments: [{ method: "cash", amount_cents: -1_949 }],
};

const DEPOSIT: OnlineBooking = {
  paidToday: true,
  refundedToday: false,
  cancelledToday: false,
  amount_paid_cents: 1_250,
  refunded_cents: 0,
  processing_fee_cents: 67,
  payment_status: "paid",
};

describe("dayTotals", () => {
  it("adds up each payment method, and the online deposit once", () => {
    const totals = dayTotals([SALE], [DEPOSIT]);
    assert.deepEqual(totals.byMethod, {
      phone: 0,
      cash: 2_000,
      own_card: 4_699,
      cash_app: 0,
      venmo: 0,
      paypal: 0,
      square: 0,
      other: 0,
      online: 1_250,
    });
    assert.equal(totals.receivedCents, 7_949);
    assert.equal(totals.processingFeesCents, 67);
  });

  it("counts money paid by phone, and our fee on it", () => {
    const payments = [{ method: "phone", amount_cents: 6_699 }];
    const fees = [{ paid_at: "2026-12-24T18:00:00Z", processing_fee_cents: 225 }];
    const totals = dayTotals([{ ...SALE, payments }], [DEPOSIT], fees);
    assert.equal(totals.byMethod.phone, 6_699);
    assert.equal(totals.receivedCents, 7_949);
    assert.equal(totals.processingFeesCents, 292);
  });

  it("counts money paid to the shop's own payment apps", () => {
    const payments = [
      { method: "venmo", amount_cents: 6_000 },
      { method: "square", amount_cents: 699 },
    ];
    const totals = dayTotals([{ ...SALE, payments }], []);
    assert.equal(totals.byMethod.venmo, 6_000);
    assert.equal(totals.byMethod.square, 699);
    assert.equal(totals.receivedCents, 6_699);
  });

  it("leaves a deposit paid another day out of today", () => {
    const totals = dayTotals([SALE], [{ ...DEPOSIT, paidToday: false }]);
    assert.equal(totals.receivedCents, 6_699);
    assert.equal(totals.processingFeesCents, 0);
  });

  it("takes refunds off the money, the tax and the drawer", () => {
    const totals = dayTotals([SALE, OIL_REFUND], []);
    assert.equal(totals.byMethod.cash, 51);
    assert.equal(totals.taxCents, 0);
    assert.equal(totals.refundsCents, 1_949);
    assert.equal(totals.receivedCents, 4_750);
  });

  it("counts a voided sale as nothing, and not as a refund", () => {
    const undone: DayEntry = {
      ...SALE,
      kind: "void",
      due_cents: -6_699,
      tax_cents: -149,
      tip_cents: -1_000,
      items: SALE.items.map((i) => ({
        ...i,
        total_cents: -i.total_cents,
        tax_cents: -i.tax_cents,
      })),
      payments: SALE.payments.map((p) => ({ ...p, amount_cents: -p.amount_cents })),
    };
    const totals = dayTotals([SALE, undone], []);
    assert.equal(totals.receivedCents, 0);
    assert.equal(totals.refundsCents, 0);
    assert.deepEqual(totals.byProvider, []);
  });

  it("gives each provider their services, products and tips before tax, and the shop the rest", () => {
    assert.deepEqual(dayTotals([SALE], []).byProvider, [
      { name: "Sam", servicesCents: 5_000, productsCents: 0, tipsCents: 1_000 },
      { name: "Shop", servicesCents: 0, productsCents: 1_800, tipsCents: 0 },
    ]);
  });

  it("takes an online refund off on the day it was made, and shows the late fee kept", () => {
    const cancelled: OnlineBooking = {
      ...DEPOSIT,
      paidToday: false,
      refundedToday: true,
      cancelledToday: true,
      amount_paid_cents: 4_000,
      refunded_cents: 2_000,
      payment_status: "partially_refunded",
    };
    const totals = dayTotals([], [cancelled]);
    assert.equal(totals.byMethod.online, -2_000);
    assert.equal(totals.refundsCents, 2_000);
    assert.equal(totals.lateFeesKeptCents, 2_000);
  });

  it("doesn't call it a late fee when the refund failed: the client is still owed it", () => {
    const failed: OnlineBooking = {
      ...DEPOSIT,
      paidToday: false,
      cancelledToday: true,
      payment_status: "refund_failed",
    };
    assert.equal(dayTotals([], [failed]).lateFeesKeptCents, 0);
  });
});
