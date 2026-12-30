/**
 * What the server answers for a real shop, calculated for the sample shop (spec R35) with the
 * same code, in the browser. Nothing here can reach the database.
 */
import { analyticsFrom } from "./analytics-build.ts";
import type { AnalyticsInsightsResult } from "./analytics-insights-types.ts";
import { analyticsRange, type AnalyticsPeriod } from "./analytics-range.ts";
import { returnByMonth } from "./analytics-return.ts";
import type { ShopAnalytics } from "./analytics-types.ts";
import { SLOT_HOLDING_STATUSES } from "./booking-hold.ts";
import { toShopDate } from "./booking-time.ts";
import { isMissingSale } from "./checked-out.ts";
import { clientsWithContacts, contactResults } from "./client-contacts.ts";
import type { ClientReturn } from "./client-return.functions.ts";
import { clientKey } from "./clients.ts";
import { dayTotals } from "./day-totals.ts";
import { sampleBriefing } from "./demo-briefing.ts";
import { sampleShop, type SampleBooking, type SampleRecords } from "./demo-shop.ts";
import { SAMPLE_SHOP } from "./demo-story.ts";
import { clientsToContact, overdueFrom } from "./fill-week-build.ts";
import type { FillWeek } from "./fill-week.functions.ts";
import type { MonthMoney } from "./month-totals.functions.ts";
import { monthTotals } from "./month-totals.ts";
import { monthOf } from "./months.ts";
import { openHours } from "./open-hours.ts";

const ZONE = SAMPLE_SHOP.timezone;
const WEEK_DAYS = 7;

export type SampleAnswers = ReturnType<typeof sampleAnswers>;

/** What a visitor marks as contacted is kept only here, so it's gone when the page is. */
export function sampleAnswers(now: Date) {
  const records = sampleShop(now);
  const today = toShopDate(now, ZONE);
  let made = 0;

  return {
    analytics: (period: AnalyticsPeriod) => analytics(records, period, now),
    monthTotals: (month?: string) => monthMoney(records, month ?? monthOf(today), monthOf(today)),
    fillWeek: () => fillWeek(records, today, now),
    clientReturn: (): ClientReturn => ({
      locked: false,
      months: returnByMonth(records.bookings, ZONE, now),
    }),
    insights: (days: number): AnalyticsInsightsResult => ({
      state: "ready",
      briefing: sampleBriefing(analytics(records, { days }, now)),
      generatedAt: now.toISOString(),
      rangeDays: days,
      stale: false,
      model: null,
    }),
    recordContact(key: string) {
      const booking = records.bookings.filter((b) => clientKey(b) === key).at(-1);
      if (!booking) return;
      made += 1;
      records.contacts.unshift({
        id: `demo-contact-${made}`,
        booking_id: booking.id,
        contacted_on: today,
        created_at: now.toISOString(),
      });
    },
    undoContact(contactId: string) {
      records.contacts = records.contacts.filter((contact) => contact.id !== contactId);
    },
  };
}

/** From the first moment until just before the second. */
const isBetween = (at: string | null, start: Date, end: Date): at is string =>
  at !== null && Date.parse(at) >= start.getTime() && Date.parse(at) < end.getTime();

function analytics(records: SampleRecords, period: AnalyticsPeriod, now: Date): ShopAnalytics {
  const range = analyticsRange(period, ZONE, now);
  const { previousStart, start, end } = range;
  const result = analyticsFrom(
    {
      bookings: records.bookings.filter((b) => isBetween(b.starts_at, previousStart, end)),
      priorVisits: records.bookings.filter((b) => new Date(b.starts_at) < start),
      services: records.services,
      providers: records.providers,
      hours: records.hours,
      receipts: receiptsBetween(records, previousStart, end),
      sales: records.sales.filter((sale) => isBetween(sale.created_at, start, end)),
      laterVoids: [],
      invites: records.invites.filter((invite) => isBetween(invite.sent_at, start, end)),
      feedback: records.feedback.filter((f) => isBetween(f.created_at, start, end)),
      previousFeedback: records.feedback.filter((f) =>
        isBetween(f.created_at, previousStart, start),
      ),
    },
    { range, timeZone: ZONE, now },
  );
  return { locked: false, ...result };
}

/** The same money, on the same days, as `loadReceipts` finds for a real shop. */
function receiptsBetween({ sales, bookings }: SampleRecords, start: Date, end: Date) {
  return [
    ...sales.map((sale) => ({ at: sale.created_at, cents: sale.due_cents })),
    ...bookings.map((b) => ({ at: b.paid_at, cents: b.amount_paid_cents })),
    ...bookings.map((b) => ({ at: b.refunded_at, cents: -b.refunded_cents })),
  ].flatMap(({ at, cents }) => (isBetween(at, start, end) ? [{ at, cents }] : []));
}

function monthMoney(records: SampleRecords, month: string, thisMonth: string): MonthMoney {
  const isInMonth = (at: string | null) => at !== null && monthOf(toShopDate(at, ZONE)) === month;
  const online = records.bookings
    .filter((b) => b.amount_paid_cents > 0)
    .map((b) => ({
      ...b,
      paidToday: isInMonth(b.paid_at),
      refundedToday: isInMonth(b.refunded_at),
      cancelledToday: isInMonth(b.cancelled_at),
    }));
  const sales = records.sales.filter((sale) => monthOf(sale.shop_date) === month);
  const expenses = records.expenses.filter((e) => monthOf(e.expense_date) === month);
  const missing = records.bookings.filter(
    (b) => b.status === "completed" && isMissingSale(b) && isInMonth(b.starts_at),
  );
  return {
    month,
    thisMonth,
    totals: monthTotals(dayTotals(sales, online), expenses),
    missingSales: missing.length,
  };
}

function fillWeek(records: SampleRecords, today: string, now: Date): FillWeek {
  const activeProviders = records.providers.filter((p) => p.is_active).length;
  const days = openHours({
    hours: records.hours,
    bookings: records.bookings.filter(isUpcoming(now)).map((b) => ({
      providerId: b.provider_id,
      start: Date.parse(b.starts_at),
      end: Date.parse(b.ends_at),
      status: b.status,
      holdExpiresAt: null,
    })),
    activeProviders,
    nowMs: now.getTime(),
    timeZone: ZONE,
    days: WEEK_DAYS,
  });
  return { locked: false, days, activeProviders, overdue: overdue(records, today, now) };
}

const isUpcoming = (now: Date) => (booking: SampleBooking) =>
  (SLOT_HOLDING_STATUSES as readonly string[]).includes(booking.status) &&
  new Date(booking.ends_at) > now;

function overdue({ bookings, contacts }: SampleRecords, today: string, now: Date) {
  const clients = clientsWithContacts(bookings, contacts, now);
  const emailOf = new Map(bookings.map((b) => [clientKey(b), b.customer_email]));
  const candidates = clientsToContact(clients, today).map((client) => ({
    ...client,
    email: emailOf.get(client.key) ?? null,
  }));
  const results = contactResults(bookings, contacts, { today, timeZone: ZONE });
  return overdueFrom({ clients, candidates, results, today });
}
