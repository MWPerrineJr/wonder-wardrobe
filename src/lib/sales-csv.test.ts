import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { salesCsv, type CsvSale } from "./sales-csv.ts";

const SALE: CsvSale = {
  id: "sale-1",
  kind: "sale",
  corrects_sale_id: null,
  shop_date: "2026-12-24",
  created_at: "2026-12-25T02:30:00Z",
  subtotal_cents: 6_800,
  discount_cents: 0,
  cash_discount_cents: 0,
  tax_cents: 149,
  tip_cents: 1_000,
  tip_provider_name: "Sam",
  total_cents: 7_949,
  deposit_cents: 1_250,
  items: [
    { name: "Haircut", quantity: 1, provider_name: "Sam" },
    { name: "Beard oil", quantity: 2, provider_name: null },
  ],
  payments: [
    { method: "cash", amount_cents: 2_000 },
    { method: "own_card", amount_cents: 4_699 },
  ],
};

const rows = (sales: CsvSale[]) => salesCsv(sales, "America/Chicago").trimEnd().split("\r\n");

describe("salesCsv", () => {
  it("has a heading row even with no sales", () => {
    assert.deepEqual(rows([]), [
      "Date,Time,Type,Sale,Corrects sale,Items,Providers,Services and products,Discount,Cash discount,Tax,Tip,Tip for,Total,Paid online before,Cash,Own card reader,Other,Cash App,Venmo,PayPal,Square,Pay by phone",
    ]);
  });

  it("writes one row for each sale, on the shop's clock", () => {
    assert.equal(
      rows([SALE])[1],
      "2026-12-24,8:30 PM,Sale,sale-1,,Haircut; 2 x Beard oil,Sam,68.00,0.00,0.00,1.49,10.00,Sam,79.49,12.50,20.00,46.99,0.00,0.00,0.00,0.00,0.00,0.00",
    );
  });

  it("writes refunds as negative amounts that point to their sale", () => {
    const refund: CsvSale = {
      ...SALE,
      id: "refund-1",
      kind: "refund",
      corrects_sale_id: "sale-1",
      total_cents: -1_949,
      items: [{ name: "Beard oil", quantity: -2, provider_name: null }],
      payments: [{ method: "cash", amount_cents: -1_949 }],
    };
    const row = rows([refund])[1];
    assert.match(row, /Refund,refund-1,sale-1,2 x Beard oil,/);
    assert.match(row, /,-19\.49,/);
  });

  it("has a column for each payment app, and for pay by phone", () => {
    const payments = [
      { method: "phone", amount_cents: 550 },
      { method: "cash_app", amount_cents: 6_000 },
      { method: "paypal", amount_cents: 699 },
    ];
    assert.match(
      rows([{ ...SALE, payments }])[1],
      /,0\.00,0\.00,0\.00,60\.00,0\.00,6\.99,0\.00,5\.50$/,
    );
  });

  it("quotes commas, quotes and line breaks", () => {
    const row = salesCsv(
      [{ ...SALE, items: [{ name: 'Wax, 4" "strong"\nhold', quantity: 1, provider_name: null }] }],
      "America/Chicago",
    );
    assert.ok(row.includes('"Wax, 4"" ""strong""\nhold"'));
  });

  it("stops a spreadsheet from running text as a formula", () => {
    for (const name of ["=HYPERLINK(1)", "+1", "-1", "@SUM(A1)", "\t=1"]) {
      const row = rows([{ ...SALE, items: [{ name, quantity: 1, provider_name: null }] }])[1];
      assert.ok(row.includes(`'${name}`), name);
    }
  });
});
