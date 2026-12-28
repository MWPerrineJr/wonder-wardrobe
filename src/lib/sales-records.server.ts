/** Loads a shop's sales and online payments. Days and months share it, so they agree (R33). */
import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";
import { addDays, toInstant, toShopDate } from "@/lib/booking-time";
import type { OnlineBooking } from "@/lib/day-totals";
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
  const { start, end } = shopDatesToInstants(dates, timeZone);
  const inDates = (column: string) => `and(${column}.gte.${start},${column}.lt.${end})`;
  const isInDates = (instant: string | null) => {
    if (instant === null) return false;
    const date = toShopDate(instant, timeZone);
    return date >= dates.first && date <= dates.last;
  };
  const bookings: OnlineBooking[] = [];
  for (;;) {
    const { data, error } = await supabase
      .from("bookings")
      .select(
        "amount_paid_cents, refunded_cents, processing_fee_cents, payment_status, paid_at, refunded_at, cancelled_at",
      )
      .eq("shop_id", shopId)
      .gt("amount_paid_cents", 0)
      .or([inDates("paid_at"), inDates("refunded_at"), inDates("cancelled_at")].join(","))
      .order("id")
      .range(bookings.length, bookings.length + PAGE_SIZE - 1);
    if (error) throw dbError(error, "sales-records");
    bookings.push(
      ...data.map((booking) => ({
        ...booking,
        paidToday: isInDates(booking.paid_at),
        refundedToday: isInDates(booking.refunded_at),
        cancelledToday: isInDates(booking.cancelled_at),
      })),
    );
    if (data.length < PAGE_SIZE) return bookings;
  }
}
