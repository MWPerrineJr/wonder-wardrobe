import type { SupabaseClient } from "@supabase/supabase-js";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { addDays, toInstant, toShopDate } from "@/lib/booking-time";
import { isClosedPrepaidBooking } from "@/lib/cancellation";
import { dbError } from "@/lib/db-error";
import { requireShopKind } from "@/lib/payments-request.server";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";

export type ProviderBooking = {
  id: string;
  starts_at: string;
  ends_at: string;
  status: string;
  price_cents: number;
  customer_name: string | null;
  customer_phone: string | null;
  notes: string | null;
  payment_status: string;
  amount_paid_cents: number;
  refunded_cents: number;
  shop_id: string;
  /** Only the shop's owner can check out, or see that it's done (R31). */
  canCheckOut: boolean;
  checkedOut: boolean;
  service: { id: string; name: string; duration_minutes: number } | null;
  /** Null when the customer was happy with anyone. */
  provider: { display_name: string } | null;
  shop: { timezone: string };
};

export type ProviderDay = {
  /** Whose appointments these are, and today at their (first) shop; null when the account has no shop or provider profile. */
  schedule: { title: string; shopNames: string; today: string } | null;
  bookings: ProviderBooking[];
};

const MAX_RANGE_DAYS = 62;

export type ProviderProfile = {
  displayName: string;
  avatarUrl: string | null;
  shopName: string;
  shopSlug: string;
} | null;

/** Identity strip for the provider terminal — no hardcoded shop names. */
export const getMyProviderProfile = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<ProviderProfile> => {
    const { data, error } = await context.supabase
      .from("providers")
      .select("display_name, avatar_url, shop:shops(name, slug)")
      .eq("user_id", context.userId)
      // An owner has a profile in each of their shops.
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (error) throw dbError(error, "provider");
    const shopJoin = data?.shop;
    const shop = Array.isArray(shopJoin) ? shopJoin[0] : shopJoin;
    if (!data || !shop) return null;
    return {
      displayName: data.display_name,
      avatarUrl: data.avatar_url,
      shopName: shop.name,
      shopSlug: shop.slug,
    };
  });

type ScheduleScope = {
  filter: string;
  ownedShopIds: string[];
  schedule: NonNullable<ProviderDay["schedule"]>;
};

/**
 * Owners see every appointment at their shops: nobody else can see one booked with "any
 * provider", or with staff who have no login. Other providers see their own.
 */
async function findScheduleScope(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<ScheduleScope | null> {
  const [shops, seats] = await Promise.all([
    supabase.from("shops").select("id, name, timezone").eq("owner_id", userId).order("created_at"),
    supabase
      .from("providers")
      .select("id, display_name, shop:shops(name, timezone)")
      .eq("user_id", userId)
      .order("created_at"),
  ]);
  if (shops.error) throw dbError(shops.error, "provider");
  if (seats.error) throw dbError(seats.error, "provider");

  const filters: string[] = [];
  if (shops.data.length) filters.push(`shop_id.in.(${shops.data.map((s) => s.id).join(",")})`);
  if (seats.data.length) filters.push(`provider_id.in.(${seats.data.map((p) => p.id).join(",")})`);
  if (!filters.length) return null;

  const firstShop = shops.data[0] ?? seats.data[0]!.shop;
  const shopNames = new Set([
    ...shops.data.map((s) => s.name),
    ...seats.data.map((p) => p.shop.name),
  ]);
  return {
    filter: filters.join(","),
    ownedShopIds: shops.data.map((s) => s.id),
    schedule: {
      title: shops.data.length ? "All providers" : seats.data[0]!.display_name,
      shopNames: [...shopNames].join(", "),
      today: toShopDate(new Date(), firstShop.timezone),
    },
  };
}

/**
 * Appointments between two dates (YYYY-MM-DD, inclusive) on each shop's own calendar, for
 * the day, week and month views.
 */
export const getMyProviderRange = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      })
      .parse(input),
  )
  .handler(async ({ data, context }): Promise<ProviderDay> => {
    const { supabase, userId } = context;
    const scope = await findScheduleScope(supabase, userId);
    if (!scope) return { schedule: null, bookings: [] };

    if (data.endDate >= addDays(data.startDate, MAX_RANGE_DAYS)) {
      throw new Error("Date range too large");
    }
    // Shops can be in different zones, and no zone is more than a day from UTC. So fetch
    // a day extra on each side, then keep what falls in the range at its own shop.
    const fetchFrom = toInstant(addDays(data.startDate, -1), "00:00", "UTC");
    const fetchUntil = toInstant(addDays(data.endDate, 2), "00:00", "UTC");

    const { data: bookings, error } = await supabase
      .from("bookings")
      .select(
        `id, shop_id, starts_at, ends_at, status, price_cents, customer_name, customer_phone, notes,
         payment_status, amount_paid_cents, refunded_cents, sales(kind),
         service:services(id, name, duration_minutes), provider:providers(display_name), shop:shops(timezone)`,
      )
      .or(scope.filter)
      .gte("starts_at", fetchFrom.toISOString())
      .lt("starts_at", fetchUntil.toISOString())
      .order("starts_at");
    if (error) throw dbError(error, "provider");

    const inRange = bookings.filter((b) => {
      const date = toShopDate(b.starts_at, b.shop.timezone);
      return date >= data.startDate && date <= data.endDate;
    });
    return {
      schedule: scope.schedule,
      bookings: inRange.map(({ sales, ...booking }) => ({
        ...booking,
        ...checkoutState(booking, sales, scope.ownedShopIds.includes(booking.shop_id)),
      })),
    };
  });

/** Checked out while one of its sales isn't voided. */
function checkoutState(
  booking: { status: string; payment_status: string },
  sales: readonly { kind: string }[],
  isOwner: boolean,
) {
  const count = (kind: string) => sales.filter((sale) => sale.kind === kind).length;
  const checkedOut = count("sale") > count("void");
  const isOpen =
    ["pending", "confirmed", "completed"].includes(booking.status) &&
    booking.payment_status !== "awaiting_payment";
  return { checkedOut, canCheckOut: isOwner && isOpen && !checkedOut };
}

/** The booking, if this person owns its shop or is its provider. Its customer may not. */
async function bookingForShopSide(admin: SupabaseClient<Database>, id: string, userId: string) {
  const { data: booking, error } = await admin
    .from("bookings")
    .select(
      "id, shop_id, status, payment_status, shop:shops(owner_id), provider:providers(user_id)",
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw dbError(error, "provider");
  const isShopSide = booking?.shop.owner_id === userId || booking?.provider?.user_id === userId;
  if (!booking || !isShopSide) throw new Error("Only the shop can change this appointment");
  // Cancelling refunds the payment, so the other kind of shop is refused (R28).
  await requireShopKind(booking.shop_id);
  return booking;
}

export const setBookingStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        bookingId: z.string().uuid(),
        status: z.enum(["pending", "confirmed", "completed", "cancelled", "no_show"]),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const booking = await bookingForShopSide(supabaseAdmin, data.bookingId, context.userId);

    if (data.status === "cancelled") {
      const { cancelBooking } = await import("@/lib/booking-cancellation.server");
      return cancelBooking(supabaseAdmin, booking.id, "shop");
    }
    if (isClosedPrepaidBooking(booking)) {
      throw new Error("This prepaid appointment was cancelled. Ask the customer to book again.");
    }

    const { data: saved, error } = await supabaseAdmin
      .from("bookings")
      .update({ status: data.status })
      .eq("id", booking.id)
      // Changed by someone else since we read it, for example cancelled and refunded.
      .eq("status", booking.status)
      .select("id, status")
      .maybeSingle();
    if (error) throw dbError(error, "provider");
    if (!saved) throw new Error("This appointment just changed. Refresh and try again.");

    if (saved.status === "confirmed") {
      try {
        const { enqueueCalendarSync } = await import("@/lib/booking-calendar-outbox");
        await enqueueCalendarSync(supabaseAdmin, saved.id);
      } catch (e) {
        console.error("[provider] calendar enqueue skipped", e);
      }
    }
    return { ...saved, refundCents: 0, feeCents: 0, refundError: null };
  });
