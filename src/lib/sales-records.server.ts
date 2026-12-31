/** Loads a shop's sales and online payments. Days and months share it, so they agree (R33). */
import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";
import { addDays, toInstant, toShopDate } from "@/lib/booking-time";
import type { OnlineBooking, PhoneFee } from "@/lib/day-totals";
import { dbError } from "@/lib/db-error";

type Client = SupabaseClient<Database>;

/** First and last day on the shop's clock (YYYY-MM-DD), both included. */
export type ShopDates = { first: string; last: string };

/** The API returns at most 1,000 rows at a time. */
const PAGE_SIZE = 1000;

const SALE_COLUMNS = `id, booking_id, kind, corrects_sale_id, shop_date, created_at, subtotal_cents,
  discount_cents, cash_discount_cents, tax_cents, tip_cents, tip_provider_id, tip_provider_name,
  total_cents, deposit_cents, due_cents,
  items:sale_items(id, corrects_item_id, position, kind, name, quantity, provider_id, provider_name, tax_cents, total_cents),
  payments:sale_payments(method, amount_cents)` as const;

export async function shopTimeZone(supabase: Client, shopId: string): Promise<string> {
  const { data, error } = await supabase.from("shops").select("timezone").eq("id", shopId).single();
  if (error) throw dbError(error, "sales-records");
  return data.timezone;
}

/** The moments the days start and end: from the first, up to but not including the second. */
export function shopDatesToInstants({ first, last }: ShopDates, timeZone: string) {
  return {
    start: toInstant(first, "00:00", timeZone).toISOString(),
    end: toInstant(addDays(last, 1), "00:00", timeZone).toISOString(),
  };
}

/** Oldest first, a page at a time, so a long history is never cut short. Every sale without dates. */
export async function loadSales(supabase: Client, shopId: string, dates?: ShopDates) {
  const page = (from: number) => {
    const query = supabase.from("sales").select(SALE_COLUMNS).eq("shop_id", shopId);
    return (dates ? query.gte("shop_date", dates.first).lte("shop_date", dates.last) : query)
      .order("created_at")
      .order("id")
      .order("position", { referencedTable: "sale_items" })
      .range(from, from + PAGE_SIZE - 1);
  };
  type SaleRow = NonNullable<Awaited<ReturnType<typeof page>>["data"]>[number];
  const sales: SaleRow[] = [];
  for (;;) {
    const { data, error } = await page(sales.length);
    if (error) throw dbError(error, "sales-records");
    sales.push(...data);
    if (data.length < PAGE_SIZE) return sales;
  }
}

/** Online money is dated by the booking: when it was paid, refunded or cancelled. */
export async function loadOnlineBookings(
  supabase: Client,
  shopId: string,
  dates: ShopDates,
  timeZone: string,
): Promise<OnlineBooking[]> {
  const isInDates = (instant: string | null) => {
    if (instant === null) return false;
    const date = toShopDate(instant, timeZone);
    return date >= dates.first && date <= dates.last;
  };
  const bookings = await loadPaidBookings(supabase, shopId, shopDatesToInstants(dates, timeZone));
  return bookings.map((booking) => ({
    ...booking,
    paidToday: isInDates(booking.paid_at),
    refundedToday: isInDates(booking.refunded_at),
    cancelledToday: isInDates(booking.cancelled_at),
  }));
}

type Period = { start: string; end: string };

function movedIn({ start, end }: Period): string {
  return ["paid_at", "refunded_at", "cancelled_at"]
    .map((column) => `and(${column}.gte.${start},${column}.lt.${end})`)
    .join(",");
}

/**
 * Our fees on the shop's payments by phone, in the days or all of them. The caller must have
 * checked who is asking: only the server can read these rows.
 */
export async function loadPhoneFees(
  shopId: string,
  timeZone: string,
  dates?: ShopDates,
): Promise<PhoneFee[]> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const period = dates && shopDatesToInstants(dates, timeZone);
  const page = (from: number) => {
    const query = supabaseAdmin
      .from("phone_payments")
      .select("paid_at, processing_fee_cents")
      .eq("shop_id", shopId)
      .eq("status", "paid")
      .not("paid_at", "is", null);
    return (period ? query.gte("paid_at", period.start).lt("paid_at", period.end) : query)
      .order("id")
      .range(from, from + PAGE_SIZE - 1);
  };
  const fees: PhoneFee[] = [];
  for (;;) {
    const { data, error } = await page(fees.length);
    if (error) throw dbError(error, "sales-records");
    fees.push(...data.map((fee) => ({ ...fee, paid_at: fee.paid_at! })));
    if (data.length < PAGE_SIZE) return fees;
  }
}

/** Bookings with online money that were paid, refunded or cancelled in the period, or all of them. */
export async function loadPaidBookings(supabase: Client, shopId: string, period?: Period) {
  const page = (from: number) => {
    const query = supabase
      .from("bookings")
      .select(
        "amount_paid_cents, refunded_cents, processing_fee_cents, payment_status, paid_at, refunded_at, cancelled_at",
      )
      .eq("shop_id", shopId)
      .gt("amount_paid_cents", 0);
    return (period ? query.or(movedIn(period)) : query)
      .order("id")
      .range(from, from + PAGE_SIZE - 1);
  };
  type BookingRow = NonNullable<Awaited<ReturnType<typeof page>>["data"]>[number];
  const bookings: BookingRow[] = [];
  for (;;) {
    const { data, error } = await page(bookings.length);
    if (error) throw dbError(error, "sales-records");
    bookings.push(...data);
    if (data.length < PAGE_SIZE) return bookings;
  }
}
