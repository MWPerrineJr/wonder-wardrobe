import type { SupabaseClient } from "@supabase/supabase-js";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import { addDays, toInstant, toShopDate } from "@/lib/booking-time";
import {
  CloseDayInput,
  DaySalesInput,
  RefundSaleInput,
  VoidSaleInput,
} from "@/lib/checkout.schemas";
import { requireCheckoutShop } from "@/lib/checkout.server";
import { dayTotals, type DayTotals, type OnlineBooking } from "@/lib/day-totals";
import { dbError } from "@/lib/db-error";
import { requireOwnedShop } from "@/lib/owned-shop.server";
import { salesCsv } from "@/lib/sales-csv";

type Client = SupabaseClient<Database>;

/** The API returns at most 1,000 rows at a time. */
const PAGE_SIZE = 1000;

const SALE_COLUMNS = `id, booking_id, kind, corrects_sale_id, shop_date, created_at, subtotal_cents,
  discount_cents, cash_discount_cents, tax_cents, tip_cents, tip_provider_id, tip_provider_name,
  total_cents, deposit_cents, due_cents,
  items:sale_items(id, corrects_item_id, position, kind, name, quantity, provider_id, provider_name, tax_cents, total_cents),
  payments:sale_payments(method, amount_cents)` as const;

export type DayClosing = {
  id: string;
  expected_cash_cents: number;
  counted_cash_cents: number;
  note: string | null;
  closed_at: string;
};

export const getDaySales = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => DaySalesInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireCheckoutShop(supabase, userId, data.shopId);
    const timeZone = await shopTimeZone(supabase, data.shopId);
    const today = toShopDate(new Date(), timeZone);
    const date = data.date ?? today;

    const [entries, online, corrections, closings] = await Promise.all([
      loadSales(supabase, data.shopId, { date }),
      loadOnlineBookings(supabase, data.shopId, date, timeZone),
      loadCorrections(supabase, data.shopId, date),
      supabase
        .from("day_closings")
        .select("id, expected_cash_cents, counted_cash_cents, note, closed_at")
        .eq("shop_id", data.shopId)
        .eq("shop_date", date)
        .order("closed_at", { ascending: false }),
    ]);
    if (closings.error) throw dbError(closings.error, "daily-totals");

    const totals: DayTotals = dayTotals(entries, online);
    return { date, today, timeZone, totals, entries, corrections, closings: closings.data };
  });

export type DaySales = Awaited<ReturnType<typeof getDaySales>>;

export const voidSale = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => VoidSaleInput.parse(input))
  .handler(async ({ data, context }): Promise<{ entryId: string }> => {
    await requireCheckoutShop(context.supabase, context.userId, data.shopId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: entryId, error } = await supabaseAdmin.rpc("void_sale", {
      p_shop_id: data.shopId,
      p_request_id: data.requestId,
      p_sale_id: data.saleId,
    });
    if (error) throw dbError(error, "daily-totals");
    return { entryId };
  });

export const refundSale = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => RefundSaleInput.parse(input))
  .handler(async ({ data, context }): Promise<{ entryId: string }> => {
    await requireCheckoutShop(context.supabase, context.userId, data.shopId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: entryId, error } = await supabaseAdmin.rpc("refund_sale", {
      p_shop_id: data.shopId,
      p_request_id: data.requestId,
      p_sale_id: data.saleId,
      p_item_ids: data.itemIds,
      p_tip_cents: data.tipCents,
      p_method: data.method,
    });
    if (error) throw dbError(error, "daily-totals");
    return { entryId };
  });

export const closeDay = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => CloseDayInput.parse(input))
  .handler(async ({ data, context }): Promise<{ closingId: string }> => {
    await requireCheckoutShop(context.supabase, context.userId, data.shopId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: closingId, error } = await supabaseAdmin.rpc("close_day", {
      p_shop_id: data.shopId,
      p_shop_date: data.date,
      p_counted_cash_cents: data.countedCashCents,
      p_note: data.note || undefined,
    });
    if (error) throw dbError(error, "daily-totals");
    return { closingId };
  });

/** Every sale as a file. An offline shop's owner can still take their records (R32). */
export const downloadSales = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ shopId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }): Promise<{ csv: string; count: number }> => {
    await requireOwnedShop(context.supabase, context.userId, data.shopId);
    const [sales, timeZone] = await Promise.all([
      loadSales(context.supabase, data.shopId, {}),
      shopTimeZone(context.supabase, data.shopId),
    ]);
    return { csv: salesCsv(sales, timeZone), count: sales.length };
  });

async function shopTimeZone(supabase: Client, shopId: string): Promise<string> {
  const { data, error } = await supabase.from("shops").select("timezone").eq("id", shopId).single();
  if (error) throw dbError(error, "daily-totals");
  return data.timezone;
}

function salesPage(supabase: Client, shopId: string, date: string | undefined, from: number) {
  const query = supabase.from("sales").select(SALE_COLUMNS).eq("shop_id", shopId);
  return (date ? query.eq("shop_date", date) : query)
    .order("created_at")
    .order("id")
    .order("position", { referencedTable: "sale_items" })
    .range(from, from + PAGE_SIZE - 1);
}

type SaleRow = NonNullable<Awaited<ReturnType<typeof salesPage>>["data"]>[number];

/** Oldest first, a page at a time, so a long history is never cut short. */
async function loadSales(supabase: Client, shopId: string, options: { date?: string }) {
  const sales: SaleRow[] = [];
  for (;;) {
    const { data, error } = await salesPage(supabase, shopId, options.date, sales.length);
    if (error) throw dbError(error, "daily-totals");
    sales.push(...data);
    if (data.length < PAGE_SIZE) return sales;
  }
}

/** Voids and refunds of the day's sales, whenever made, so the screen offers what's left. */
async function loadCorrections(supabase: Client, shopId: string, date: string) {
  const { data, error } = await supabase
    .from("sales")
    .select(
      "id, kind, corrects_sale_id, tip_cents, items:sale_items(corrects_item_id), corrected:corrects_sale_id!inner(shop_date)",
    )
    .eq("shop_id", shopId)
    .eq("corrected.shop_date", date);
  if (error) throw dbError(error, "daily-totals");
  return data;
}

/** Online money is dated by the booking: when it was paid, refunded or cancelled. */
async function loadOnlineBookings(
  supabase: Client,
  shopId: string,
  date: string,
  timeZone: string,
): Promise<OnlineBooking[]> {
  const start = toInstant(date, "00:00", timeZone).toISOString();
  const end = toInstant(addDays(date, 1), "00:00", timeZone).toISOString();
  const onDay = (column: string) => `and(${column}.gte.${start},${column}.lt.${end})`;
  const { data, error } = await supabase
    .from("bookings")
    .select(
      "amount_paid_cents, refunded_cents, processing_fee_cents, payment_status, paid_at, refunded_at, cancelled_at",
    )
    .eq("shop_id", shopId)
    .gt("amount_paid_cents", 0)
    .or([onDay("paid_at"), onDay("refunded_at"), onDay("cancelled_at")].join(","));
  if (error) throw dbError(error, "daily-totals");
  const isToday = (instant: string | null) =>
    instant !== null && toShopDate(instant, timeZone) === date;
  return data.map((booking) => ({
    ...booking,
    paidToday: isToday(booking.paid_at),
    refundedToday: isToday(booking.refunded_at),
    cancelledToday: isToday(booking.cancelled_at),
  }));
}
