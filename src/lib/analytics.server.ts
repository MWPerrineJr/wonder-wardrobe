// Server-only aggregation for the owner analytics dashboard. Everything is
// computed here so the browser only receives finished, serializable DTOs.
import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";
import { allPages } from "@/lib/all-pages";
import { capacity, weekHours, type SavedHours } from "@/lib/analytics-capacity";
import { hourFullness } from "@/lib/analytics-fullness";
import { clientMix, returningVisits, type EarlierVisit, type Visit } from "@/lib/analytics-clients";
import { bookedTime, withBookedTime, type TimedAppointment } from "@/lib/analytics-hourly";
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
} from "@/lib/analytics-sales";
import { isVisit } from "@/lib/clients";
import type { AnalyticsRange } from "@/lib/analytics-range";
import { bucketKey, bucketKeys, bucketLabel, shopWeekdayAndHour } from "@/lib/analytics-buckets";
import { dbError } from "@/lib/db-error";
import { loadReceipts, type Receipt } from "@/lib/received-money.server";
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
} from "@/lib/analytics-types";

type Client = SupabaseClient<Database>;

type BookingRow = Visit & Appointment & TimedAppointment;

/** Left at the payment page, before and after the app gave the time away: never booked (R9). */
const NEVER_BOOKED = "(awaiting_payment,failed)";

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

/** A sale in the range that was voided after it still never happened (R31). */
async function loadVoidsSince(supabase: Client, shopId: string, since: Date): Promise<SaleEntry[]> {
  const voids = await allPages("analytics", (from, to) =>
    supabase
      .from("sales")
      .select("id, kind, corrects_sale_id")
      .eq("shop_id", shopId)
      .eq("kind", "void")
      .gte("created_at", since.toISOString())
      .order("id")
      .range(from, to),
  );
  return voids.map((entry) => ({ ...entry, items: [] }));
}

export async function buildShopAnalytics(
  supabase: Client,
  options: { shopId: string; range: AnalyticsRange; timeZone: string },
): Promise<Omit<ShopAnalytics, "locked">> {
  const { shopId, range, timeZone } = options;
  const { start, end, previousStart: prevStart, days } = range;
  const granularity = granularityForDays(days);

  const sel = (s: string): string => s;

  const [
    all,
    servicesRes,
    providersRes,
    hoursRes,
    invites,
    priorVisits,
    receipts,
    sales,
    laterVoids,
  ] = await Promise.all([
    allPages("analytics", (from, to) =>
      supabase
        .from("bookings")
        .select(
          sel(
            "id, starts_at, ends_at, status, price_cents, service_id, provider_id, customer_id, customer_name, customer_phone, source, sales(kind, items:sale_items(kind, total_cents, tax_cents, provider_id, provider_name))",
          ),
        )
        .eq("shop_id", shopId)
        .gte("starts_at", prevStart.toISOString())
        .lt("starts_at", end.toISOString())
        .not("payment_status", "in", NEVER_BOOKED)
        .order("starts_at", { ascending: true })
        .order("id")
        .range(from, to)
        .returns<BookingRow[]>(),
    ),
    supabase
      .from("services")
      .select(sel("id, name"))
      .eq("shop_id", shopId)
      .returns<{ id: string; name: string }[]>(),
    supabase
      .from("providers")
      .select(sel("id, display_name, is_active"))
      .eq("shop_id", shopId)
      .returns<{ id: string; display_name: string; is_active: boolean }[]>(),
    supabase
      .from("shop_hours")
      .select(sel("weekday, open_time, close_time, is_closed"))
      .eq("shop_id", shopId)
      .returns<{ weekday: number; open_time: string; close_time: string; is_closed: boolean }[]>(),
    allPages("analytics", (from, to) =>
      supabase
        .from("survey_invites")
        .select(sel("id, provider_id, sent_at, responded_at, feedback_id, rating_hint"))
        .eq("shop_id", shopId)
        .gte("sent_at", start.toISOString())
        .lt("sent_at", end.toISOString())
        .order("id")
        .range(from, to)
        .returns<
          {
            id: string;
            provider_id: string | null;
            sent_at: string;
            responded_at: string | null;
            feedback_id: string | null;
            rating_hint: number | null;
          }[]
        >(),
    ),
    allPages("analytics", (from, to) =>
      supabase
        .from("bookings")
        .select(sel("id, status, customer_id, customer_name, customer_phone, source"))
        .eq("shop_id", shopId)
        .lt("starts_at", start.toISOString())
        .order("id")
        .range(from, to)
        .returns<EarlierVisit[]>(),
    ),
    loadReceipts(supabase, shopId, prevStart, end),
    allPages("analytics", (from, to) =>
      supabase
        .from("sales")
        .select(
          sel(
            "id, kind, corrects_sale_id, items:sale_items(kind, name, provider_id, provider_name, quantity, total_cents, tax_cents)",
          ),
        )
        .eq("shop_id", shopId)
        .gte("created_at", start.toISOString())
        .lt("created_at", end.toISOString())
        .order("id")
        .range(from, to)
        .returns<SaleEntry[]>(),
    ),
    loadVoidsSince(supabase, shopId, end),
  ]);

  for (const res of [servicesRes, providersRes, hoursRes]) {
    if (res.error) throw dbError(res.error, "analytics");
  }

  const currentReceipts = receipts.filter((r) => new Date(r.at) >= start);
  const previousReceipts = receipts.filter((r) => new Date(r.at) < start);

  const current = all.filter((b) => new Date(b.starts_at) >= start);
  const previous = all.filter((b) => new Date(b.starts_at) < start);

  const serviceNames = new Map((servicesRes.data ?? []).map((s) => [s.id, s.name] as const));
  const providerNames = new Map(
    (providersRes.data ?? []).map((p) => [p.id, p.display_name] as const),
  );

  // ---------- feedback (ratings + sentiment) ----------
  const feedback = await allPages("analytics", (from, to) =>
    supabase
      .from("customer_feedback")
      .select(sel("id, rating, sentiment_label, created_at"))
      .eq("shop_id", shopId)
      // Suspected fake reviews stay out of ratings until the owner releases them.
      .eq("is_quarantined", false)
      .gte("created_at", start.toISOString())
      .lt("created_at", end.toISOString())
      .order("id")
      .range(from, to)
      .returns<{ id: string; rating: number | null; sentiment_label: string | null }[]>(),
  );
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
      lostRatePct: rows.length === 0 ? 0 : ((cancelled + noShow) / rows.length) * 100,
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
  const sold = salesLines(current, [...sales, ...laterVoids], serviceNames);
  const now = new Date();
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
  const hours = hoursRes.data ?? [];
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
  const busiestCell = cells.reduce<HeatmapCell | null>(
    (best, cell) => (cell.count > 0 && (!best || cell.count > best.count) ? cell : best),
    null,
  );
  const bookedMinutes = sum(
    current
      .filter(isBooked)
      .map((b) => (new Date(b.ends_at).getTime() - new Date(b.starts_at).getTime()) / 60000),
  );
  const openTime = {
    hours,
    weekdayCounts: range.weekdayCounts,
    providers: (providersRes.data ?? []).filter((p) => p.is_active).length,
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

  const prevFeedback = await allPages("analytics", (from, to) =>
    supabase
      .from("customer_feedback")
      .select(sel("rating"))
      .eq("shop_id", shopId)
      .eq("is_quarantined", false)
      .gte("created_at", prevStart.toISOString())
      .lt("created_at", start.toISOString())
      .order("id")
      .range(from, to)
      .returns<{ rating: number | null }[]>(),
  );
  const prevRatings = prevFeedback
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
      busiest: busiestCell
        ? { weekday: busiestCell.weekday, hour: busiestCell.hour, count: busiestCell.count }
        : null,
    },
    retention: clientMix(current, priorVisits),
  };
}
