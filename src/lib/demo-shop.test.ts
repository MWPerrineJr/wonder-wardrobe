import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { openDays } from "./analytics-capacity.ts";
import { shopWeekdayAndHour } from "./analytics-buckets.ts";
import { formatShopTime, toShopDate } from "./booking-time.ts";
import { sampleShop, type SampleRecords } from "./demo-shop.ts";
import { SAMPLE_SHOP } from "./demo-story.ts";
import { addMonths, monthOf } from "./months.ts";
import { toMinutes } from "./slot-grid.ts";

const ZONE = SAMPLE_SHOP.timezone;
const NOW = new Date("2026-12-30T18:00:00Z");
/** An ordinary day, the first of a year, a leap day, a closed day, and both clock changes. */
const DAYS = [
  NOW,
  new Date("2027-01-01T15:00:00Z"),
  new Date("2028-02-29T23:30:00Z"),
  new Date("2027-03-14T17:00:00Z"),
  new Date("2027-11-07T17:00:00Z"),
  new Date("2027-06-15T05:30:00Z"),
];

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
const receivedIn = ({ sales }: SampleRecords, inMonth: (month: string) => boolean) =>
  sum(sales.filter((s) => inMonth(monthOf(s.shop_date))).map((s) => s.due_cents));

describe("the sample shop's records", () => {
  it("are the same for everyone on the same day", () => {
    assert.deepEqual(sampleShop(NOW), sampleShop(new Date(NOW)));
  });

  it("don't change what already happened as the day goes on", () => {
    const morning = new Date("2026-12-30T16:00:00Z");
    const ended = (records: SampleRecords) =>
      records.bookings
        .filter((b) => new Date(b.ends_at) <= morning)
        .map((b) => [b.id, b.starts_at, b.status, b.customer_name]);
    assert.deepEqual(ended(sampleShop(NOW)), ended(sampleShop(morning)));
  });

  for (const now of DAYS) {
    describe(`on ${now.toISOString()}`, () => {
      const records = sampleShop(now);
      const { bookings, sales, feedback, invites, expenses, contacts } = records;
      const thisMonth = monthOf(toShopDate(now, ZONE));

      it("start three years back and run into the coming week", () => {
        const months = new Set(bookings.map((b) => monthOf(toShopDate(b.starts_at, ZONE))));
        assert.ok(months.has(addMonths(thisMonth, -36)));
        assert.ok(!months.has(addMonths(thisMonth, -37)));
        assert.ok(bookings.some((b) => new Date(b.starts_at) > now));
      });

      it("bring in more each year", () => {
        const [first, second, third] = [36, 24, 12].map((ago) =>
          receivedIn(
            records,
            (month) =>
              month >= addMonths(thisMonth, -ago) && month < addMonths(thisMonth, 12 - ago),
          ),
        );
        assert.ok(first! < second! && second! < third!, `${first}, ${second}, ${third}`);
      });

      it("are busiest in December", () => {
        for (const year of [1, 2, 3]) {
          const december = `${Number(thisMonth.slice(0, 4)) - year}-12`;
          const before = Array.from({ length: 11 }, (_, i) => addMonths(december, -i - 1));
          if (before.at(-1)! < addMonths(thisMonth, -36)) continue;
          const average = receivedIn(records, (month) => before.includes(month)) / before.length;
          assert.ok(receivedIn(records, (month) => month === december) > average, december);
        }
      });

      it("have no visits on the big holidays", () => {
        const dates = bookings.map((b) => toShopDate(b.starts_at, ZONE).slice(5));
        assert.ok(dates.every((date) => !["01-01", "07-04", "12-25"].includes(date)));
      });

      it("lose about 1 in 12 appointments", () => {
        const past = bookings.filter((b) => new Date(b.ends_at) <= now);
        const lost = past.filter((b) => b.status === "cancelled" || b.status === "no_show");
        const share = lost.length / past.length;
        assert.ok(share > 0.06 && share < 0.11, String(share));
      });

      it("fit the opening hours, with one client at a time", () => {
        const week = openDays(records.hours);
        let lastEnd = "";
        for (const b of bookings.filter((b) => b.status !== "cancelled")) {
          const day = week[shopWeekdayAndHour(b.starts_at, ZONE).weekday]!;
          const clock = (at: string) =>
            toMinutes(
              formatShopTime(at, ZONE, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }),
            );
          assert.ok(!day.closed, b.starts_at);
          assert.ok(clock(b.starts_at) >= day.openMinute, b.starts_at);
          assert.ok(clock(b.ends_at) <= day.closeMinute, b.ends_at);
          assert.ok(b.starts_at >= lastEnd, `${b.id} overlaps`);
          lastEnd = b.ends_at;
        }
      });

      it("hold nothing from the future, except what's booked", () => {
        const moments = [
          ...sales.map((s) => s.created_at),
          ...feedback.map((f) => f.created_at),
          ...invites.map((i) => i.sent_at),
          ...contacts.map((c) => c.created_at),
          ...bookings.flatMap((b) => [b.created_at, b.paid_at, b.refunded_at, b.cancelled_at]),
        ];
        const later = moments.filter((at) => at !== null && new Date(at) > now);
        assert.deepEqual(later, []);
        assert.ok(expenses.every((e) => e.expense_date <= toShopDate(now, ZONE)));
        const upcoming = bookings.filter((b) => new Date(b.ends_at) > now);
        assert.ok(upcoming.every((b) => b.status === "confirmed" && b.sales.length === 0));
      });

      it("are the work of one barber, who pays themselves no wages", () => {
        assert.equal(records.providers.length, 1);
        assert.deepEqual([...new Set(bookings.map((b) => b.provider_id))], ["barber-1"]);
        assert.ok(expenses.every((e) => e.category !== "wages"));
      });

      it("name nobody real", () => {
        for (const b of bookings) {
          if (b.customer_email) assert.match(b.customer_email, /^[a-z.]+\d*@example\.com$/);
          if (b.customer_phone) assert.match(b.customer_phone, /^\(\d{3}\) 555-01\d{2}$/);
        }
      });

      it("give each walk-in a phone number of their own", () => {
        const nameOf = new Map<string, string>();
        for (const b of bookings.filter((b) => b.source === "walk_in")) {
          const known = nameOf.get(b.customer_phone!) ?? b.customer_name;
          assert.equal(b.customer_name, known);
          nameOf.set(b.customer_phone!, known!);
        }
      });
    });
  }
});
