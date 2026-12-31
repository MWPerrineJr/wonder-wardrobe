import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { toShopDate } from "./booking-time.ts";
import { sampleAnswers, type SampleAnswers } from "./demo-answers.ts";
import { SAMPLE_SHOP } from "./demo-story.ts";
import { addMonths, lastDayOf, monthOf } from "./months.ts";

const DAYS = ["2026-12-30T18:00:00Z", "2027-01-01T15:00:00Z", "2027-03-14T17:00:00Z"];

for (const day of DAYS) {
  describe(`the sample shop's answers on ${day}`, () => {
    const now = new Date(day);
    const today = toShopDate(now, SAMPLE_SHOP.timezone);
    const answers: SampleAnswers = sampleAnswers(now);
    const inMonth = (ago: number) => {
      const month = addMonths(monthOf(today), -ago);
      const last = lastDayOf(month);
      return { month, from: `${month}-01`, to: last > today ? today : last };
    };

    it("receive the same in a month on Sales and in analytics", () => {
      for (const ago of [0, 1, 13]) {
        const { month, from, to } = inMonth(ago);
        const { totals } = answers.monthTotals(month);
        const { kpis } = answers.analytics({ from, to });
        assert.equal(kpis.revenueCollectedCents.current, totals.receivedCents, month);
        assert.ok(ago === 0 || totals.receivedCents > 0);
      }
    });

    it("make a profit in every finished month, after rent and the other bills", () => {
      for (let ago = 1; ago <= 36; ago += 1) {
        const { month, totals } = answers.monthTotals(inMonth(ago).month);
        assert.ok(totals.expensesCents > 0 && totals.profitCents > 0, month);
      }
    });

    it("show Tuesday afternoon as the quietest time of the year", () => {
      const { fullness } = answers.analytics({ days: 365 }).utilization;
      const quietest = [...fullness].sort((a, b) => a.fullPct - b.fullPct)[0]!;
      assert.equal(quietest.weekday, 2);
      assert.ok(quietest.hour >= 13 && quietest.hour < 16, String(quietest.hour));
    });

    it("have something to show in every part of the page, for every period", () => {
      for (const days of [7, 30, 90, 365]) {
        const { locked, lost, products, providers, surveys, retention } = answers.analytics({
          days,
        });
        assert.equal(locked, false);
        assert.ok(lost.cents > 0 && products.length > 0 && surveys.avgRating !== null);
        assert.deepEqual(
          providers.map((p) => p.name),
          ["Marcus Bell"],
        );
        assert.ok(days === 7 || retention.topRepeat.length > 0);
      }
    });

    it("have open hours to fill and clients to win back, who can all be reached", () => {
      const week = answers.fillWeek();
      assert.ok(!week.locked);
      assert.equal(week.days.length, 7);
      assert.ok(week.days.some((d) => d.freeMinutes > 0 && d.freeMinutes < d.totalMinutes));
      assert.equal(week.overdue.first.length, 5);
      assert.ok(week.overdue.first.every((c) => c.email || c.phone));
      assert.ok(week.overdue.contacted.count > 0);
      assert.ok(week.overdue.results.booked > 0);
      // Far more would look like a shop nobody comes back to.
      assert.ok(week.overdue.count > 25 && week.overdue.count < 120, String(week.overdue.count));
    });

    it("show new clients coming back", () => {
      const back = answers.clientReturn();
      assert.ok(!back.locked);
      assert.ok(back.months.some((m) => m.decided > 0 && m.returned > 0));
    });

    it("brief on the figures the page shows", () => {
      const { kpis } = answers.analytics({ days: 30 });
      const result = answers.insights(30);
      assert.ok(result.state === "ready");
      const text = JSON.stringify(result.briefing);
      const received = Math.round(kpis.revenueCollectedCents.current / 100).toLocaleString("en-US");
      assert.ok(text.includes(`$${received}`), text);
      assert.doesNotMatch(text, /NaN|undefined|null|Infinity/);
    });

    it("still remember someone contacted in the demo, until undone", () => {
      const own = sampleAnswers(now);
      const before = own.fillWeek();
      assert.ok(!before.locked);
      const { key } = before.overdue.first[0]!;
      own.recordContact(key);
      const after = own.fillWeek();
      assert.ok(!after.locked);
      assert.ok(after.overdue.first.every((c) => c.key !== key));
      const contacted = after.overdue.contacted.latest.find((c) => c.key === key);
      assert.ok(contacted);
      own.undoContact(contacted.contactId);
      assert.deepEqual(own.fillWeek(), before);
    });
  });
}

it("never open on a loss in January, the quietest month", () => {
  for (const year of [2027, 2028]) {
    for (let day = 1; day <= 31; day += 1) {
      const at = new Date(Date.UTC(year, 0, day, 17));
      const { totals } = sampleAnswers(at).monthTotals();
      assert.ok(totals.profitCents >= 0, `${at.toISOString()}: ${totals.profitCents}`);
    }
  }
});
