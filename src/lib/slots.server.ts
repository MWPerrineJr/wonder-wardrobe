import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { addDays, toInstant } from "@/lib/booking-time";
import { dbError } from "@/lib/db-error";
import { DEFAULT_CLOSE, DEFAULT_OPEN, freeSlotTimes, toMinutes } from "@/lib/slot-grid";

/** The barber's open times, and who they are, for online booking and the walk-in page. */
export async function computeSlots(input: {
  shopId: string;
  serviceId: string;
  date: string;
}): Promise<{ slots: string[]; closed: boolean; barberId: string | null }> {
  const { data: shop, error: shopErr } = await supabaseAdmin
    .from("shops")
    .select("timezone")
    .eq("id", input.shopId)
    .maybeSingle();
  if (shopErr) throw dbError(shopErr, "booking");
  if (!shop) throw new Error("Shop not found");
  const timeZone = shop.timezone;

  const { data: service, error: svcErr } = await supabaseAdmin
    .from("services")
    .select("id, duration_minutes, shop_id, is_active")
    .eq("id", input.serviceId)
    .maybeSingle();
  if (svcErr) throw dbError(svcErr, "booking");
  if (!service || service.shop_id !== input.shopId || !service.is_active)
    throw new Error("Service not found for this shop");

  const [y, m, d] = input.date.split("-").map(Number);
  const weekday = new Date(Date.UTC(y!, (m ?? 1) - 1, d ?? 1)).getUTCDay();
  const { data: hours, error: hoursErr } = await supabaseAdmin
    .from("shop_hours")
    .select("open_time, close_time, is_closed")
    .eq("shop_id", input.shopId)
    .eq("weekday", weekday)
    .maybeSingle();
  if (hoursErr) throw dbError(hoursErr, "booking");
  if (hours?.is_closed) return { slots: [], closed: true, barberId: null };

  const { data: providerRows, error: provErr } = await supabaseAdmin
    .from("providers")
    .select("id")
    .eq("shop_id", input.shopId)
    .eq("is_active", true);
  if (provErr) throw dbError(provErr, "booking");
  // A shop has one barber taking bookings, or none while they've stopped (R7).
  const barberId = providerRows[0]?.id ?? null;

  const dayStart = toInstant(input.date, "00:00", timeZone);
  const dayEnd = toInstant(addDays(input.date, 1), "00:00", timeZone);
  const { data: rows, error } = await supabaseAdmin
    .from("bookings")
    .select("starts_at, ends_at, provider_id, status, hold_expires_at")
    .eq("shop_id", input.shopId)
    .in("status", ["pending", "confirmed"])
    .gte("starts_at", dayStart.toISOString())
    .lt("starts_at", dayEnd.toISOString());
  if (error) throw dbError(error, "booking");

  let busy: Array<{ start: number; end: number }> = [];
  if (barberId) {
    const { listGoogleBusy } = await import("@/server/googleCalendar.server");
    busy = await listGoogleBusy(barberId, dayStart.toISOString(), dayEnd.toISOString());
  }

  const slots = freeSlotTimes({
    date: input.date,
    timeZone,
    openMinutes: toMinutes((hours?.open_time ?? DEFAULT_OPEN).slice(0, 5)),
    closeMinutes: toMinutes((hours?.close_time ?? DEFAULT_CLOSE).slice(0, 5)),
    durationMinutes: service.duration_minutes,
    nowMs: Date.now(),
    occupying: (rows ?? []).map((r) => ({
      providerId: r.provider_id,
      start: new Date(r.starts_at).getTime(),
      end: new Date(r.ends_at).getTime(),
      status: r.status,
      holdExpiresAt: r.hold_expires_at,
    })),
    activeProviderCount: providerRows.length,
    providerId: barberId,
    busy,
  });
  return { slots, closed: false, barberId };
}
