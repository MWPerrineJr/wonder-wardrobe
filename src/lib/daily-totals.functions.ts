import type { SupabaseClient } from "@supabase/supabase-js";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import { toShopDate } from "@/lib/booking-time";
import {
  CloseDayInput,
  DaySalesInput,
  RefundSaleInput,
  VoidSaleInput,
} from "@/lib/checkout.schemas";
import { requireCheckoutShop } from "@/lib/checkout.server";
import { dayTotals, type DayTotals } from "@/lib/day-totals";
import { dbError } from "@/lib/db-error";
import { requireOwnedShop } from "@/lib/owned-shop.server";
import { salesCsv } from "@/lib/sales-csv";
import { loadOnlineBookings, loadSales, shopTimeZone } from "@/lib/sales-records.server";

type Client = SupabaseClient<Database>;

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
      loadSales(supabase, data.shopId, { first: date, last: date }),
      loadOnlineBookings(supabase, data.shopId, { first: date, last: date }, timeZone),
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
      loadSales(context.supabase, data.shopId),
      shopTimeZone(context.supabase, data.shopId),
    ]);
    return { csv: salesCsv(sales, timeZone), count: sales.length };
  });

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
