import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { accountantCsv, type AccountantRecords } from "./accountant-csv.ts";

const ZONE = "America/Chicago";
const NONE: AccountantRecords = { sales: [], payments: [], phoneFees: [], expenses: [] };
const SALE = {
  kind: "sale",
  shop_date: "2026-12-10",
  due_cents: 6_699,
  tax_cents: 149,
  tip_cents: 1_000,
  items: [
    { name: "Haircut", quantity: 1 },
    { name: "Beard oil", quantity: 2 },
  ],
  payments: [
    { method: "cash", amount_cents: 2_000 },
    { method: "own_card", amount_cents: 4_699 },
  ],
};
/** Paid at 11:30 PM on the shop's December 9, which is already December 10 in UTC. */
const PAYMENT = {
  amount_paid_cents: 1_250,
  refunded_cents: 0,
  processing_fee_cents: 67,
  paid_at: "2026-12-10T05:30:00Z",
  refunded_at: null,
};
const EXPENSE = {
  expense_date: "2026-12-01",
  category: "rent",
  supplier: "Landlord",
  note: null,
  amount_cents: 1_500,
};

const rows = (records: Partial<AccountantRecords>) =>
  accountantCsv({ ...NONE, ...records }, ZONE)
    .csv.trimEnd()
    .split("\r\n")
    .slice(1);

describe("accountantCsv", () => {
  it("has a heading row, and counts no records, when there are none", () => {
    assert.deepEqual(accountantCsv(NONE, ZONE), {
      csv: "Date,Type,Category,Paid to,Details,Paid with,Amount,Sales tax in it,Tips in it,Counts toward profit\r\n",
      count: 0,
    });
  });

  it("lists sales, online money, fees and expenses by date on the shop's clock", () => {
    assert.deepEqual(rows({ sales: [SALE], payments: [PAYMENT], expenses: [EXPENSE] }), [
      "2026-12-01,Expense,Rent,Landlord,,,-15.00,0.00,0.00,-15.00",
      "2026-12-09,Online payment,,,,Online,12.50,0.00,0.00,12.50",
      "2026-12-09,Processing fee,,Stripe,,,-0.67,0.00,0.00,-0.67",
      "2026-12-10,Sale,,,Haircut; 2 x Beard oil,Cash + Own card reader,66.99,1.49,10.00,55.50",
    ]);
  });

  it("lists our fee on a payment by phone, whose money is in its sale", () => {
    const sale = { ...SALE, payments: [{ method: "phone", amount_cents: 6_699 }] };
    const phoneFees = [{ paid_at: "2026-12-10T18:00:00Z", processing_fee_cents: 225 }];
    assert.deepEqual(rows({ sales: [sale], phoneFees }), [
      "2026-12-10,Sale,,,Haircut; 2 x Beard oil,Pay by phone,66.99,1.49,10.00,55.50",
      "2026-12-10,Processing fee,,Stripe,,,-2.25,0.00,0.00,-2.25",
    ]);
  });

  it("writes refunds as money out, on the day they were given", () => {
    const refund = {
      ...SALE,
      kind: "refund",
      shop_date: "2026-12-12",
      due_cents: -1_949,
      tax_cents: -149,
      tip_cents: 0,
      items: [{ name: "Beard oil", quantity: -2 }],
      payments: [{ method: "cash", amount_cents: -1_949 }],
    };
    const payment = {
      ...PAYMENT,
      processing_fee_cents: null,
      refunded_cents: 1_250,
      refunded_at: "2026-12-15T18:00:00Z",
    };
    assert.deepEqual(rows({ sales: [refund], payments: [payment] }), [
      "2026-12-09,Online payment,,,,Online,12.50,0.00,0.00,12.50",
      "2026-12-12,Refund,,,2 x Beard oil,Cash,-19.49,-1.49,0.00,-18.00",
      "2026-12-15,Online refund,,,,Online,-12.50,0.00,0.00,-12.50",
    ]);
  });

  it("stops a spreadsheet from running the owner's text as a formula", () => {
    const [row] = rows({ expenses: [{ ...EXPENSE, supplier: "=1+1", note: "@SUM(A1), twice" }] });
    assert.equal(row, `2026-12-01,Expense,Rent,'=1+1,"'@SUM(A1), twice",,-15.00,0.00,0.00,-15.00`);
  });
});
