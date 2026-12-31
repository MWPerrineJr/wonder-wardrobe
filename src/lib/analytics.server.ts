// Loads a shop's records for the owner analytics page. The server also does the
// calculating, so the browser only receives finished, serializable DTOs.
import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";
import { allPages } from "@/lib/all-pages";
import {
  analyticsFrom,
  type BookingRow,
  type FeedbackRow,
  type SurveyInvite,
} from "@/lib/analytics-build";
import type { SavedHours } from "@/lib/analytics-capacity";
import type { EarlierVisit } from "@/lib/analytics-clients";
import type { AnalyticsRange } from "@/lib/analytics-range";
import type { SaleEntry } from "@/lib/analytics-sales";
import type { ShopAnalytics } from "@/lib/analytics-types";
import { dbError } from "@/lib/db-error";
import { loadReceipts } from "@/lib/received-money.server";

type Client = SupabaseClient<Database>;

/** Left at the payment page, before and after the app gave the time away: never booked (R9). */
const NEVER_BOOKED = "(awaiting_payment,failed)";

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
  const { start, end, previousStart: prevStart } = range;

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
        .returns<SurveyInvite[]>(),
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
      .returns<FeedbackRow[]>(),
  );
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

  return analyticsFrom(
    {
      bookings: all,
      priorVisits,
      services: servicesRes.data ?? [],
      providers: providersRes.data ?? [],
      hours: hoursRes.data ?? [],
      receipts,
      sales,
      laterVoids,
      invites,
      feedback,
      previousFeedback: prevFeedback,
    },
    { range, timeZone, now: new Date() },
  );
}
