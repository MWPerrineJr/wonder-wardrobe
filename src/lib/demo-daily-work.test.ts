import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { toShopDate } from "./booking-time.ts";
import type { ClientSummary } from "./clients.ts";
import { sampleAnswers } from "./demo-answers.ts";
import { MONTHLY_EXPENSES, SAMPLE_SHOP } from "./demo-story.ts";
import { addMonths, monthOf } from "./months.ts";
import { saleTotals } from "./sale-totals.ts";

/** An ordinary day, a holiday, a Sunday with a clock change, and a Tuesday before opening. */
const DAYS = [
  "2026-12-30T18:00:00Z",
  "2027-01-01T15:00:00Z",
  "2027-03-14T17:00:00Z",
  "2027-06-15T12:30:00Z",
];
const sum = (amounts: number[]) => amounts.reduce((a, b) => a + b, 0);

for (const now of DAYS.map((day) => new Date(day))) {
  describe(`the sample shop's daily work on ${now.toISOString()}`, () => {
    const answers = sampleAnswers(now);
    const today = toShopDate(now, SAMPLE_SHOP.timezone);

    it("opens Sales on the last full day, closed, with a day's work for one barber", () => {
      const { date } = answers.startAt;
      const day = answers.daySales(date);
      assert.ok(date < today);
      assert.equal(day.today, today);
      assert.ok(day.entries.length >= 5, `${date}: ${day.entries.length}`);
      assert.equal(day.totals.byProvider.length, 1);
      assert.equal(day.closings.length, 1);
      assert.equal(day.closings[0]!.expected_cash_cents, day.totals.byMethod.cash);
      assert.ok(new Date(day.closings[0]!.closed_at) < now);
    });

    it("opens today when no day is chosen, and doesn't close it early", () => {
      const day = answers.daySales();
      assert.equal(day.date, today);
      assert.deepEqual(day.closings, []);
    });

    it("adds the days of a month up to the month", () => {
      const month = addMonths(monthOf(today), -1);
      const dates = Array.from(
        { length: 31 },
        (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`,
      );
      const received = sum(dates.map((date) => answers.daySales(date).totals.receivedCents));
      assert.equal(received, answers.monthTotals(month).totals.receivedCents);
    });

    it("adds up in every sale: what was sold, less the deposit, is what was paid", () => {
      for (const sale of answers.daySales(answers.startAt.date).entries) {
        assert.equal(sale.total_cents, sum(sale.items.map((i) => i.total_cents)) + sale.tip_cents);
        assert.equal(sale.subtotal_cents, sale.total_cents - sale.tip_cents - sale.tax_cents);
        assert.equal(sale.due_cents, sale.total_cents - sale.deposit_cents);
        assert.equal(sum(sale.payments.map((p) => p.amount_cents)), sale.due_cents);
      }
    });

    it("lists the same expenses as the month's profit counts, newest first", () => {
      const { month } = answers.startAt;
      const { expenses, repeating } = answers.monthExpenses(month);
      const spent = sum(expenses.map((e) => e.amount_cents));
      assert.ok(spent > 0);
      assert.equal(spent, answers.monthTotals(month).totals.expensesCents);
      const dates = expenses.map((e) => e.expense_date);
      assert.deepEqual(dates, [...dates].sort().reverse());
      assert.equal(repeating.length, MONTHLY_EXPENSES.length);
    });

    it("opens on a month that made a profit", () => {
      const { totals } = answers.monthTotals(answers.startAt.month);
      assert.ok(totals.profitCents > 0, String(totals.profitCents));
    });

    it("lists each client once, with the visits that opening them shows", () => {
      const clients = answers.clients();
      assert.equal(new Set(clients.map((c) => c.key)).size, clients.length);
      const detailOf = (client: ClientSummary) =>
        answers.clientDetail(client.customer_id, client.walk_in_phones);
      const walkIn = clients.find((c) => c.walk_in)!;
      const regular = clients.find((c) => !c.walk_in)!;
      for (const client of [walkIn, regular]) {
        const { bookings } = detailOf(client);
        const visits = bookings.filter((b) => b.status === "completed").length;
        assert.equal(visits, client.visits, client.name);
        assert.ok(bookings.every((b) => b.service && b.provider));
        const starts = bookings.map((b) => b.starts_at);
        assert.deepEqual(starts, [...starts].sort().reverse());
      }
      assert.match(regular.email ?? "", /@example\.com$/);
      assert.ok(detailOf(regular).notes.length > 0);
      assert.deepEqual(detailOf(walkIn).notes, []);
    });

    it("makes files for the owner and the accountant with every record", () => {
      const sales = answers.salesFile();
      assert.ok(sales.count > 5_000);
      assert.equal(sales.csv.trimEnd().split("\r\n").length, sales.count + 1);
      const accountant = answers.accountantFile();
      assert.ok(accountant.count > sales.count);
      assert.doesNotMatch(sales.csv + accountant.csv, /NaN|undefined|null/);
    });

    it("can fill in a new sale at today's prices", () => {
      const { settings, services, providers, booking } = answers.checkout();
      assert.equal(booking, null);
      assert.equal(providers.length, 1);
      const [service] = services;
      const line = { kind: "service" as const, unitPriceCents: service!.price_cents, quantity: 1 };
      const totals = saleTotals(
        { lines: [line], discountCents: 0, tipCents: 0, depositCents: 0, paidInCash: true },
        settings,
      );
      assert.equal(totals.dueCents, service!.price_cents);
    });
  });
}
