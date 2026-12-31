/**
 * Every figure on the owner's analytics page, calculated from a shop's saved records (spec R9).
 * The server loads the records of a real shop; the demo makes up its own (R35).
 */
import { bucketKey, bucketKeys, bucketLabel, shopWeekdayAndHour } from "./analytics-buckets.ts";
import { capacity, weekHours, type SavedHours } from "./analytics-capacity.ts";
import { clientMix, returningVisits, type EarlierVisit, type Visit } from "./analytics-clients.ts";
import { hourFullness } from "./analytics-fullness.ts";
import { bookedTime, withBookedTime, type TimedAppointment } from "./analytics-hourly.ts";
import type { AnalyticsRange } from "./analytics-range.ts";
import {
  appointmentProviderRow,
  isBooked,
  salesByProduct,
  salesByProvider,
  salesByService,
  salesLines,
  serviceName,
  serviceRow,
  type Appointment,
  type SaleEntry,
} from "./analytics-sales.ts";
import {
  granularityForDays,
  type HeatmapCell,
  type ProductRow,
  type ProviderRow,
  type SeriesPoint,
  type ServiceRow,
  type ShopAnalytics,
  type SurveyStats,
  type TrendValue,
} from "./analytics-types.ts";
import { isVisit } from "./clients.ts";

export type BookingRow = Visit & Appointment & TimedAppointment;

/** Money in, or out when it's less than zero, at a moment. */
export type Receipt = { at: string; cents: number };

export type SurveyInvite = {
  id: string;
  provider_id: string | null;
  sent_at: string;
  responded_at: string | null;
  feedback_id: string | null;
  rating_hint: number | null;
};

export type FeedbackRow = { id: string; rating: number | null; sentiment_label: string | null };

export type AnalyticsRecords = {
  /** From the start of the previous period to the end of this one, oldest first. */
  bookings: BookingRow[];
  /** Everything before this period, to tell who is new. */
  priorVisits: EarlierVisit[];
  services: { id: string; name: string }[];
  providers: { id: string; display_name: string; is_active: boolean }[];
  hours: SavedHours[];
  /** Both periods. */
  receipts: Receipt[];
  sales: SaleEntry[];
  /** Voids made after the period. */
  laterVoids: SaleEntry[];
  /** The rest is this period only. */
  invites: SurveyInvite[];
  feedback: FeedbackRow[];
  previousFeedback: { rating: number | null }[];
};

function trend(current: number, previous: number): TrendValue {
  return { current, previous };
}

function sum(values: number[]): number {
  return values.reduce((a, b) => a + b, 0);
}

function bookedRevenue(rows: BookingRow[]): number {
  return sum(rows.filter(isBooked).map((b) => b.price_cents));
}

function received(receipts: readonly Receipt[]): number {
  return sum(receipts.map((r) => r.cents));
}

function ratingAverage(values: number[]): number {
  return values.length === 0 ? 0 : values.reduce((a, b) => a + b, 0) / values.length;
}

export function analyticsFrom(
  saved: AnalyticsRecords,
  options: { range: AnalyticsRange; timeZone: string; now: Date },
): Omit<ShopAnalytics, "locked"> {
  const { range, timeZone, now } = options;
  const { start, end, days } = range;
  const { priorVisits, invites, feedback, hours } = saved;
  const granularity = granularityForDays(days);

  const currentReceipts = saved.receipts.filter((r) => new Date(r.at) >= start);
  const previousReceipts = saved.receipts.filter((r) => new Date(r.at) < start);

  const current = saved.bookings.filter((b) => new Date(b.starts_at) >= start);
  const previous = saved.bookings.filter((b) => new Date(b.starts_at) < start);

  const serviceNames = new Map(saved.services.map((s) => [s.id, s.name] as const));
  const providerNames = new Map(saved.providers.map((p) => [p.id, p.display_name] as const));

  const feedbackRating = new Map(feedback.map((f) => [f.id, f.rating]));

  // ---------- time series ----------
  const keys = bucketKeys(start, new Date(end.getTime() - 1), granularity, timeZone);
  const byBucket = new Map<string, BookingRow[]>(keys.map((k) => [k, []]));
  for (const b of current) {
    const key = bucketKey(b.starts_at, granularity, timeZone);
    const list = byBucket.get(key);
    if (list) list.push(b);
    else byBucket.set(key, [b]);
  }

  const returning = returningVisits(current, priorVisits);

  const series: SeriesPoint[] = keys.map((key) => {
    const rows = byBucket.get(key) ?? [];
    const cancelled = rows.filter((b) => b.status === "cancelled").length;
    const noShow = rows.filter((b) => b.status === "no_show").length;
    const visits = rows.filter(isVisit);
    return {
      bucket: key,
      label: bucketLabel(key, granularity),
      revenueBookedCents: bookedRevenue(rows),
      revenueCollectedCents: received(
        currentReceipts.filter((r) => bucketKey(r.at, granularity, timeZone) === key),
      ),
      total: rows.length,
      completed: rows.filter((b) => b.status === "completed").length,
      confirmed: rows.filter((b) => b.status === "confirmed").length,
      pending: rows.filter((b) => b.status === "pending").length,
      cancelled,
      noShow,
      returningSharePct:
        visits.length === 0
          ? null
          : (visits.filter((b) => returning.has(b.id)).length / visits.length) * 100,
    };
  });

  const lostRows = current.filter((b) => !isVisit(b));
  const noShows = lostRows.filter((b) => b.status === "no_show").length;
  const lost = {
    cancelled: lostRows.length - noShows,
    noShow: noShows,
    cents: sum(lostRows.map((b) => b.price_cents)),
  };

  // ---------- per-service ----------
  const sold = salesLines(current, [...saved.sales, ...saved.laterVoids], serviceNames);
  const serviceTime = bookedTime(current, (b) => serviceRow(serviceName(b, serviceNames)), now);
  const services: ServiceRow[] = withBookedTime(salesByService(sold), serviceTime).map((row) => ({
    id: row.id,
    name: row.name,
    bookings: row.count,
    revenueCents: row.salesCents,
    avgPriceCents: row.averageCents,
    sharePct: row.sharePct,
    time: row.time,
  }));
  const products: ProductRow[] = salesByProduct(sold).map((row) => ({
    id: row.id,
    name: row.name,
    sold: row.count,
    cents: row.salesCents,
    avgCents: row.averageCents,
  }));

  // ---------- per-provider ----------
  const providerRatings = new Map<string, number[]>();
  for (const invite of invites) {
    if (!invite.provider_id) continue;
    const rating =
      (invite.feedback_id ? feedbackRating.get(invite.feedback_id) : null) ?? invite.rating_hint;
    if (typeof rating !== "number") continue;
    const list = providerRatings.get(invite.provider_id) ?? [];
    list.push(rating);
    providerRatings.set(invite.provider_id, list);
  }

  const providerTime = bookedTime(current, (b) => appointmentProviderRow(b, providerNames), now);
  const providers: ProviderRow[] = withBookedTime(
    salesByProvider(sold, providerNames),
    providerTime,
  ).map((row) => {
    const ratings = providerRatings.get(row.id) ?? [];
    return {
      id: row.id,
      name: row.name,
      appointments: row.count,
      revenueCents: row.salesCents,
      avgTicketCents: row.averageCents,
      avgRating: ratings.length === 0 ? null : ratingAverage(ratings),
      sharePct: row.sharePct,
      time: row.time,
    };
  });

  // ---------- surveys ----------
  const rated = feedback.filter((f) => typeof f.rating === "number") as { rating: number }[];
  const ratingCounts = [1, 2, 3, 4, 5].map((rating) => ({
    rating,
    count: rated.filter((f) => f.rating === rating).length,
  }));
  const sentimentOrder = ["very_positive", "positive", "neutral", "negative", "very_negative"];
  const surveys: SurveyStats = {
    invitesSent: invites.length,
    responses: invites.filter((i) => i.responded_at !== null).length,
    completionRatePct:
      invites.length === 0
        ? 0
        : (invites.filter((i) => i.responded_at !== null).length / invites.length) * 100,
    avgRating: rated.length === 0 ? null : ratingAverage(rated.map((f) => f.rating)),
    ratingCounts,
    sentiment: sentimentOrder
      .map((label) => ({
        label,
        count: feedback.filter((f) => f.sentiment_label === label).length,
      }))
      .filter((s) => s.count > 0),
  };

  // ---------- utilization ----------
  const openHours = weekHours(hours);
  const minHour = Math.min(...openHours.filter((h) => !h.closed).map((h) => h.openHour), 8);
  const maxHour = Math.max(...openHours.filter((h) => !h.closed).map((h) => h.closeHour), 18);
  const counts = new Map<string, number>();
  for (const b of current) {
    if (!isVisit(b)) continue;
    const { weekday, hour } = shopWeekdayAndHour(b.starts_at, timeZone);
    counts.set(`${weekday}-${hour}`, (counts.get(`${weekday}-${hour}`) ?? 0) + 1);
  }
  const cells: HeatmapCell[] = [];
  for (let weekday = 0; weekday < 7; weekday += 1) {
    const day = openHours[weekday];
    for (let hour = minHour; hour < maxHour; hour += 1) {
      cells.push({
        weekday,
        hour,
        count: counts.get(`${weekday}-${hour}`) ?? 0,
        open: !day.closed && hour >= day.openHour && hour < day.closeHour,
      });
    }
  }
  const bookedMinutes = sum(
    current
      .filter(isBooked)
      .map((b) => (new Date(b.ends_at).getTime() - new Date(b.starts_at).getTime()) / 60000),
  );
  const openTime = {
    hours,
    weekdayCounts: range.weekdayCounts,
    providers: saved.providers.filter((p) => p.is_active).length,
  };
  const { openMinutes, capacityUsedPct } = capacity({ ...openTime, bookedMinutes });
  const fullness = hourFullness({
    ...openTime,
    appointments: current.filter(isBooked),
    timeZone,
  });

  // ---------- KPIs ----------
  const completedShare = (rows: BookingRow[]) => {
    const finished = rows.filter((b) => new Date(b.ends_at) <= now);
    return finished.length === 0
      ? 0
      : (finished.filter((b) => b.status === "completed").length / finished.length) * 100;
  };
  const avgTicket = (rows: BookingRow[]) => {
    const booked = rows.filter(isBooked);
    return booked.length === 0 ? 0 : Math.round(bookedRevenue(rows) / booked.length);
  };

  const prevRatings = saved.previousFeedback
    .map((f) => f.rating)
    .filter((r): r is number => typeof r === "number");

  return {
    range: { start: start.toISOString(), end: end.toISOString(), days, granularity },
    kpis: {
      revenueBookedCents: trend(bookedRevenue(current), bookedRevenue(previous)),
      revenueCollectedCents: trend(received(currentReceipts), received(previousReceipts)),
      appointments: trend(current.length, previous.length),
      avgTicketCents: trend(avgTicket(current), avgTicket(previous)),
      completionRate: trend(completedShare(current), completedShare(previous)),
      avgRating: trend(ratingAverage(rated.map((f) => f.rating)), ratingAverage(prevRatings)),
    },
    series,
    lost,
    services,
    products,
    providers,
    surveys,
    utilization: {
      cells,
      fullness: fullness.hours,
      outsideMinutes: fullness.outsideMinutes,
      openHours,
      bookedMinutes: Math.round(bookedMinutes),
      openMinutes,
      capacityUsedPct,
    },
    retention: clientMix(current, priorVisits),
  };
}
