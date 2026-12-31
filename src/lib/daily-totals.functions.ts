import type { SupabaseClient } from "@supabase/supabase-js";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import { toShopDate } from "@/lib/booking-time";
import {
  CloseDayInput,
  DaySalesInput,
  RefundPhoneSaleInput,
  RefundSaleInput,
  VoidSaleInput,
} from "@/lib/checkout.schemas";
import { requireCheckoutShop } from "@/lib/checkout.server";
import { dayTotals, type DayTotals } from "@/lib/day-totals";
import { dbError } from "@/lib/db-error";
import { requireOwnedShop } from "@/lib/owned-shop.server";
import { requireShopKind } from "@/lib/payments-request.server";
import {
  phoneMoneyOwed,
  sendOwedPhoneMoney,
  sendPhoneRefund,
} from "@/lib/phone-payment-stripe.server";
import type { SaleMethod } from "@/lib/sale-totals";
import { salesCsv } from "@/lib/sales-csv";
import {
  loadOnlineBookings,
  loadPhoneFees,
  loadSales,
  shopTimeZone,
} from "@/lib/sales-records.server";
import { getStripeErrorMessage } from "@/lib/stripe.server";

type Client = SupabaseClient<Database>;

/** Saved, and why the money hasn't gone back to the client's card yet, if it was to. */
type Correction = { entryId: string; refundError: string | null };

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
    const dates = { first: date, last: date };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const [entries, online, phoneFees, phoneOwed, corrections, closings] = await Promise.all([
      loadSales(supabase, data.shopId, dates),
      loadOnlineBookings(supabase, data.shopId, dates, timeZone),
      loadPhoneFees(data.shopId, timeZone, dates),
      phoneMoneyOwed(supabaseAdmin, data.shopId),
      loadCorrections(supabase, data.shopId, date),
      supabase
        .from("day_closings")
        .select("id, expected_cash_cents, counted_cash_cents, note, closed_at")
        .eq("shop_id", data.shopId)
        .eq("shop_date", date)
        .order("closed_at", { ascending: false }),
    ]);
    if (closings.error) throw dbError(closings.error, "daily-totals");

    const totals: DayTotals = dayTotals(entries, online, phoneFees);
    return {
      date,
      today,
      timeZone,
      totals,
      entries,
      corrections,
      closings: closings.data,
      phoneOwed,
    };
  });

export type DaySales = Awaited<ReturnType<typeof getDaySales>>;

export const voidSale = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => VoidSaleInput.parse(input))
  .handler(async ({ data, context }): Promise<Correction> => {
    await requireCheckoutShop(context.supabase, context.userId, data.shopId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: entryId, error } = await supabaseAdmin.rpc("void_sale", {
      p_shop_id: data.shopId,
      p_request_id: data.requestId,
      p_sale_id: data.saleId,
    });
    if (error) throw dbError(error, "daily-totals");
    return { entryId, refundError: await trySendingPhoneRefund(entryId) };
  });

export const refundSale = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => RefundSaleInput.parse(input))
  .handler(async ({ data, context }): Promise<{ entryId: string }> => {
    await requireCheckoutShop(context.supabase, context.userId, data.shopId);
    return { entryId: await saveRefund(data, data.method) };
  });

/** Gives money back to the card it was paid with by phone. Saved first, then sent (R38). */
export const refundPhoneSale = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => RefundPhoneSaleInput.parse(input))
  .handler(async ({ data, context }): Promise<Correction> => {
    await requireCheckoutShop(context.supabase, context.userId, data.shopId);
    const entryId = await saveRefund(data, "phone");
    return { entryId, refundError: await trySendingPhoneRefund(entryId) };
  });

/** For the offline screen; a live shop's Sales tab gets it with the day's sales. */
export const getPhoneMoneyOwed = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ shopId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await requireOwnedShop(context.supabase, context.userId, data.shopId);
    await requireShopKind(data.shopId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    return phoneMoneyOwed(supabaseAdmin, data.shopId);
  });

/** Sends the refunds Stripe hasn't taken yet. */
export const retryPhoneRefunds = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ shopId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }): Promise<{ refundError: string | null }> => {
    // Not requireCheckoutShop: a client is still owed their money when the shop goes offline.
    await requireOwnedShop(context.supabase, context.userId, data.shopId);
    await requireShopKind(data.shopId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    return { refundError: await sendOwedPhoneMoney(supabaseAdmin, data.shopId) };
  });

async function saveRefund(refund: z.infer<typeof RefundPhoneSaleInput>, method: SaleMethod) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: entryId, error } = await supabaseAdmin.rpc("refund_sale", {
    p_shop_id: refund.shopId,
    p_request_id: refund.requestId,
    p_sale_id: refund.saleId,
    p_item_ids: refund.itemIds,
    p_tip_cents: refund.tipCents,
    p_method: method,
  });
  if (error) throw dbError(error, "daily-totals");
  return entryId;
}

/** The refund is already saved as owed, so a failure here is told, not thrown. */
async function trySendingPhoneRefund(entryId: string): Promise<string | null> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  try {
    await sendPhoneRefund(supabaseAdmin, entryId);
    return null;
  } catch (e) {
    console.error("[daily-totals] phone refund not sent", entryId, getStripeErrorMessage(e));
    return getStripeErrorMessage(e);
  }
}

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
      "id, kind, corrects_sale_id, tip_cents, items:sale_items(corrects_item_id), payments:sale_payments(method, amount_cents), corrected:corrects_sale_id!inner(shop_date)",
    )
    .eq("shop_id", shopId)
    .eq("corrected.shop_date", date);
  if (error) throw dbError(error, "daily-totals");
  return data;
}
