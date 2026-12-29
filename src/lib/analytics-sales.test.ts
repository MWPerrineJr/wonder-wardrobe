import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  appointmentProviderRow,
  salesByProduct,
  salesByProvider,
  salesByService,
  salesLines,
  type Appointment,
  type SaleEntry,
} from "./analytics-sales.ts";
import { dayTotals } from "./day-totals.ts";

const SERVICES = new Map([
  ["cut", "Haircut"],
  ["color", "Color"],
  ["wax", "Wax"],
]);
const PROVIDERS = new Map([
  ["sam", "Sam"],
  ["pat", "Pat"],
]);

let nextId = 0;
const appointment = (details: Partial<Appointment> = {}): Appointment => ({
  id: `appointment-${(nextId += 1)}`,
  status: "completed",
  price_cents: 4_000,
  service_id: "cut",
  provider_id: "sam",
  sales: [],
  ...details,
});

type Item = SaleEntry["items"][number];
const item = (details: Partial<Item> = {}): Item => ({
  kind: "service",
  name: "Haircut",
  provider_id: "sam",
  provider_name: "Sam",
  quantity: 1,
  total_cents: 4_000,
  tax_cents: 0,
  ...details,
});
const sale = (id: string, items: Item[]): SaleEntry => ({
  id,
  kind: "sale",
  corrects_sale_id: null,
  items,
});
const correction = (kind: "void" | "refund", of: SaleEntry, items = of.items): SaleEntry => ({
  id: `${kind}-${of.id}`,
  kind,
  corrects_sale_id: of.id,
  items: items.map((i) => ({
    ...i,
    quantity: -i.quantity,
    total_cents: -i.total_cents,
    tax_cents: -i.tax_cents,
  })),
});

const byService = (appointments: Appointment[], sales: SaleEntry[] = []) =>
  salesByService(salesLines(appointments, sales, SERVICES));
const byProvider = (appointments: Appointment[], sales: SaleEntry[] = []) =>
  salesByProvider(salesLines(appointments, sales, SERVICES), PROVIDERS);
const brief = (rows: { name: string; count: number; salesCents: number }[]) =>
  rows.map((row) => [row.name, row.count, row.salesCents]);

describe("appointments that aren't checked out", () => {
  it("averages only what was booked, so sales divided by count is the average", () => {
    const rows = byService([
      appointment(),
      appointment({ status: "confirmed", price_cents: 5_000 }),
      appointment({ status: "cancelled" }),
      appointment({ status: "no_show" }),
      appointment({ status: "pending" }),
    ]);
    assert.equal(rows.length, 1);
    const { name, count, salesCents, averageCents, sharePct } = rows[0]!;
    assert.deepEqual(
      { name, count, salesCents, averageCents, sharePct },
      { name: "Haircut", count: 2, salesCents: 9_000, averageCents: 4_500, sharePct: 100 },
    );
  });

  it("puts the highest sales first, and leaves out what was only cancelled", () => {
    const rows = byService([
      appointment({ price_cents: 1_000 }),
      appointment({ price_cents: 3_000, service_id: "color" }),
      appointment({ status: "cancelled", service_id: "wax" }),
    ]);
    assert.deepEqual(
      rows.map((row) => [row.name, row.sharePct]),
      [
        ["Color", 75],
        ["Haircut", 25],
      ],
    );
  });

  it("has no share to give when everything was free", () => {
    assert.equal(byService([appointment({ price_cents: 0 })])[0]?.sharePct, 0);
  });
});

describe("appointments that are checked out", () => {
  const checkedOut = { sales: [{ kind: "sale" }] };

  it("counts what the ticket charged before tax, once", () => {
    const ticket = sale("a", [item({ total_cents: 3_300, tax_cents: 300 })]);
    const visits = [appointment(checkedOut), appointment()];
    assert.deepEqual(brief(byService(visits, [ticket])), [["Haircut", 2, 7_000]]);
    assert.deepEqual(brief(byProvider(visits, [ticket])), [["Sam", 2, 7_000]]);
  });

  it("never falls back to the list price when the sale is outside the range", () => {
    assert.deepEqual(byService([appointment(checkedOut)]), []);
  });

  it("counts a sale whose appointment is outside the range", () => {
    assert.deepEqual(brief(byService([], [sale("a", [item()])])), [["Haircut", 1, 4_000]]);
  });

  it("goes back to the list price once its sale is voided", () => {
    const ticket = sale("a", [item({ total_cents: 3_000 })]);
    const voided = appointment({
      status: "confirmed",
      sales: [{ kind: "sale" }, { kind: "void" }],
    });
    const entries = [ticket, correction("void", ticket)];
    assert.deepEqual(brief(byService([voided], entries)), [["Haircut", 1, 4_000]]);
    assert.deepEqual(brief(byProvider([voided], entries)), [["Sam", 1, 4_000]]);
  });

  it("ignores a void whose sale was made just before the range starts", () => {
    assert.deepEqual(byService([], [correction("void", sale("a", [item()]))]), []);
  });

  it("takes a refund off the money, not off the number of visits", () => {
    const ticket = sale("a", [item(), item({ name: "Color", total_cents: 6_000 })]);
    const entries = [ticket, correction("refund", ticket, [ticket.items[0]!])];
    assert.deepEqual(brief(byService([], entries)), [
      ["Color", 1, 6_000],
      ["Haircut", 1, 0],
    ]);
    assert.deepEqual(brief(byProvider([], entries)), [["Sam", 1, 6_000]]);
  });

  it("shows a refund of an older sale as less than zero, without an average or a share", () => {
    const refund = correction("refund", sale("a", [item()]));
    const rows = byService([appointment({ service_id: "color" })], [refund]);
    assert.deepEqual(
      rows.map((row) => [row.name, row.salesCents, row.averageCents, row.sharePct]),
      [
        ["Color", 4_000, 4_000, 100],
        ["Haircut", -4_000, 0, 0],
      ],
    );
  });
});

describe("tickets with more than one line", () => {
  it("puts all products on one line, apart from a service with that name", () => {
    const ticket = sale("a", [
      item({ name: "Products" }),
      item({ kind: "product", name: "Oil", quantity: 2, total_cents: 3_600 }),
      item({ kind: "product", name: "Comb", total_cents: 500 }),
    ]);
    const rows = byService([], [ticket]);
    assert.deepEqual(brief(rows), [
      ["Products", 3, 4_100],
      ["Products", 1, 4_000],
    ]);
    assert.notEqual(rows[0]?.id, rows[1]?.id);
  });

  it("lists each product, adding up to the products line", () => {
    const ticket = sale("a", [
      item(),
      item({ kind: "product", name: "Oil", quantity: 2, total_cents: 3_960, tax_cents: 360 }),
      item({ kind: "product", name: "Comb", total_cents: 500 }),
    ]);
    const entries = [ticket, correction("refund", ticket, [ticket.items[2]!])];
    const lines = salesLines([appointment()], entries, SERVICES);
    assert.deepEqual(
      salesByProduct(lines).map((row) => [row.name, row.count, row.salesCents, row.averageCents]),
      [
        ["Oil", 2, 3_600, 1_800],
        ["Comb", 1, 0, 0],
      ],
    );
    const products = salesByService(lines).find((row) => row.id === "products");
    assert.equal(products?.salesCents, 3_600);
  });

  it("counts one visit for each provider on the ticket, however many lines they have", () => {
    const ticket = sale("a", [
      item(),
      item({ name: "Color", total_cents: 6_000 }),
      item({ kind: "product", name: "Oil", provider_id: "pat", total_cents: 1_800 }),
    ]);
    assert.deepEqual(brief(byProvider([], [ticket])), [
      ["Sam", 1, 10_000],
      ["Pat", 1, 1_800],
    ]);
  });

  it("keeps the name of a removed provider, and puts lines without one under Unassigned", () => {
    const ticket = sale("a", [
      item({ provider_id: null, provider_name: "Lee", total_cents: 5_000 }),
      item({ provider_id: null, provider_name: null }),
    ]);
    const visits = [appointment({ provider_id: null, price_cents: 100 })];
    assert.deepEqual(brief(byProvider(visits, [ticket])), [
      ["Lee", 1, 5_000],
      ["Unassigned", 2, 4_100],
    ]);
  });

  it("finds the row of an appointment, also after its provider was removed", () => {
    const line = { kind: "service", provider_id: null, provider_name: "Lee" };
    const shampoo = { kind: "product", provider_id: null, provider_name: "Kim" };
    const row = (provider_id: string | null, items: (typeof line)[]) =>
      appointmentProviderRow({ provider_id, sales: [{ items }] }, PROVIDERS);
    const [lee] = byProvider([], [sale("a", [item({ provider_id: null, provider_name: "Lee" })])]);
    assert.deepEqual(row(null, [shampoo, line]), { id: lee?.id, name: "Lee" });
    assert.deepEqual(row("sam", [line]), { id: "sam", name: "Sam" });
    const [unassigned] = byProvider([appointment({ provider_id: null })]);
    assert.deepEqual(row(null, []), { id: unassigned?.id, name: "Unassigned" });
  });

  it("agrees with the daily totals per provider (R32)", () => {
    const first = sale("a", [
      item({ total_cents: 4_330, tax_cents: 330 }),
      item({
        kind: "product",
        name: "Oil",
        provider_id: "pat",
        total_cents: 1_949,
        tax_cents: 149,
      }),
    ]);
    const second = sale("b", [item({ provider_id: "pat", provider_name: "Pat" })]);
    const third = sale("c", [item({ total_cents: 9_900 })]);
    const entries = [
      first,
      second,
      third,
      correction("refund", first, [first.items[1]!]),
      correction("void", third),
    ];
    const noMoney = {
      due_cents: 0,
      tax_cents: 0,
      tip_cents: 0,
      tip_provider_id: null,
      tip_provider_name: null,
      payments: [],
    };
    const daily = dayTotals(
      entries.map((entry) => ({ ...entry, ...noMoney })),
      [],
    ).byProvider.map((p) => p.servicesCents + p.productsCents);
    assert.deepEqual(
      byProvider([], entries).map((row) => row.salesCents),
      daily,
    );
    assert.deepEqual(daily, [4_000, 4_000]);
  });
});
