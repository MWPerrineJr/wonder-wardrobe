import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";
import { allPages } from "@/lib/all-pages";
import { addEmails, loadClients } from "@/lib/clients.server";
import { dbError } from "@/lib/db-error";
import type { FillWeek } from "@/lib/fill-week.functions";
import { openHours, type OpenHoursDay } from "@/lib/open-hours";
import { SLOT_HOLDING_STATUSES } from "@/lib/booking-hold";

type Client = SupabaseClient<Database>;

const DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;
const SHOWN_CLIENTS = 5;
/** A few more than are shown, in case some can't be contacted. */
const LOOKED_UP_CLIENTS = 10;

export async function loadFillWeek(
  supabase: Client,
  shopId: string,
  timeZone: string,
): Promise<Omit<Extract<FillWeek, { locked: false }>, "locked">> {
  const [week, overdue] = await Promise.all([
    loadOpenHours(supabase, shopId, timeZone),
    loadOverdue(supabase, shopId),
  ]);
  return { ...week, overdue };
}

async function loadOpenHours(
  supabase: Client,
  shopId: string,
  timeZone: string,
): Promise<{ days: OpenHoursDay[]; activeProviders: number }> {
  const now = new Date();
  const [hours, providers, bookings] = await Promise.all([
    supabase
      .from("shop_hours")
      .select("weekday, open_time, close_time, is_closed")
      .eq("shop_id", shopId),
    supabase
      .from("providers")
      .select("id", { count: "exact", head: true })
      .eq("shop_id", shopId)
      .eq("is_active", true),
    allPages("analytics", (from, to) =>
      supabase
        .from("bookings")
        .select("provider_id, starts_at, ends_at, status, hold_expires_at")
        .eq("shop_id", shopId)
        .in("status", [...SLOT_HOLDING_STATUSES])
        .gt("ends_at", now.toISOString())
        // A day more than is shown, because the last one ends later than this time of day.
        .lt("starts_at", new Date(now.getTime() + (DAYS + 1) * DAY_MS).toISOString())
        .order("id")
        .range(from, to),
    ),
  ]);
  if (hours.error) throw dbError(hours.error, "analytics");
  if (providers.error) throw dbError(providers.error, "analytics");
  const activeProviders = providers.count ?? 0;
  const days = openHours({
    hours: hours.data,
    bookings: bookings.map((b) => ({
      providerId: b.provider_id,
      start: new Date(b.starts_at).getTime(),
      end: new Date(b.ends_at).getTime(),
      status: b.status,
      holdExpiresAt: b.hold_expires_at,
    })),
    activeProviders,
    nowMs: now.getTime(),
    timeZone,
    days: DAYS,
  });
  return { days, activeProviders };
}

/** The clients "Needs a recall" lists on the Clients tab, and the first few who can be reached. */
async function loadOverdue(supabase: Client, shopId: string) {
  const lapsed = (await loadClients(supabase, shopId)).filter((c) => c.lapsed);
  const first = lapsed.slice(0, LOOKED_UP_CLIENTS);
  await addEmails(first);
  return {
    count: lapsed.length,
    first: first
      .filter((c) => c.email || c.phone)
      .slice(0, SHOWN_CLIENTS)
      .map((c) => ({
        key: c.key,
        name: c.name,
        email: c.email,
        phone: c.phone,
        visits: c.visits,
        spentCents: c.total_spent_cents,
        daysSinceLastVisit: c.days_since_last_visit ?? 0,
      })),
  };
}
