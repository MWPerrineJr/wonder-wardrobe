import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { amountDueCents } from "./booking-money.ts";
import { addDays, toShopDate } from "./booking-time.ts";
import { sampleAnswers } from "./demo-answers.ts";
import { HOURS, SAMPLE_SHOP } from "./demo-story.ts";
import { toMinutes } from "./slot-grid.ts";

/** An ordinary day, a Saturday evening before two closed days, a clock change, and late at night. */
const MOMENTS = [
  "2026-12-30T18:00:00Z",
  "2027-01-03T02:00:00Z",
  "2027-03-14T17:00:00Z",
  "2027-06-16T04:50:00Z",
];
const weekdayOf = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();

for (const now of MOMENTS.map((moment) => new Date(moment))) {
  describe(`what a client of the sample shop sees on ${now.toISOString()}`, () => {
    const answers = sampleAnswers(now);
    const { bookingContext, startAt } = answers;
    const today = toShopDate(now, SAMPLE_SHOP.timezone);
    const [service] = bookingContext.services;
    const slots = (date: string, providerId: string | null = null) =>
      answers.openSlots({ serviceId: service!.id, providerId, date });

    it("opens on a coming day that has times left", () => {
      assert.ok(startAt.bookingDate > today);
      assert.equal(slots(startAt.bookingDate).closed, false);
      assert.ok(slots(startAt.bookingDate).slots.length > 0);
    });

    it("has no times on the days the shop is closed", () => {
      for (let ahead = 0; ahead < 7; ahead += 1) {
        const date = addDays(today, ahead);
        assert.equal(slots(date).closed, HOURS[weekdayOf(date)]!.is_closed, date);
        if (slots(date).closed) assert.deepEqual(slots(date).slots, []);
      }
    });

    it("offers no time for one barber that isn't there for any, and only in opening hours", () => {
      const { close_time } = HOURS[weekdayOf(startAt.bookingDate)]!;
      const any = slots(startAt.bookingDate).slots;
      for (const { id } of bookingContext.providers) {
        const own = slots(startAt.bookingDate, id).slots;
        assert.ok(own.every((time) => any.includes(time)));
      }
      const [first] = bookingContext.providers;
      const later = Array.from({ length: 7 }, (_, i) => addDays(startAt.bookingDate, i));
      assert.ok(later.some((d) => slots(d, first!.id).slots.length < slots(d).slots.length));
      assert.ok(
        any.every((t) => toMinutes(t) + service!.duration_minutes <= toMinutes(close_time)),
      );
    });

    it("confirms the time that was chosen, without keeping it", () => {
      const date = startAt.bookingDate;
      const [time] = slots(date).slots;
      const before = answers.daySales(date);
      const { booking, checkoutUrl } = answers.book({
        serviceId: service!.id,
        providerId: "barber-2",
        date,
        time: time!,
        customerName: "Ana Visitor",
        customerPhone: "(210) 555-0100",
      });
      assert.equal(checkoutUrl, null);
      assert.equal(toShopDate(booking.starts_at, SAMPLE_SHOP.timezone), date);
      const minutes = (Date.parse(booking.ends_at) - Date.parse(booking.starts_at)) / 60_000;
      assert.equal(minutes, service!.duration_minutes);
      assert.equal(booking.provider?.display_name, "Dana Whitlock");
      assert.equal(booking.price_cents, service!.price_cents);
      assert.ok(slots(date).slots.includes(time!));
      assert.deepEqual(answers.daySales(date), before);
    });

    it("asks for the same deposit as the shop's own sales show", () => {
      const { mode, depositPercent } = bookingContext.prepay;
      const withDeposit = answers
        .daySales(startAt.date)
        .entries.filter((sale) => sale.deposit_cents > 0);
      assert.ok(withDeposit.length > 0);
      for (const { deposit_cents, items } of withDeposit) {
        assert.equal(deposit_cents, amountDueCents(items[0]!.total_cents, mode, depositPercent));
      }
    });

    it("asks a client about a visit that really was in the last days", () => {
      const { status, customerName, providerName, shopName } = answers.surveyInvite;
      assert.equal(status, "ok");
      assert.equal(shopName, SAMPLE_SHOP.name);
      const client = answers.clients().find(({ name }) => name === customerName);
      assert.ok(client);
      assert.ok(bookingContext.providers.some((p) => p.display_name === providerName));
    });
  });
}
