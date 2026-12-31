import type { SupabaseClient } from "@supabase/supabase-js";
import { createServerFn } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import { toShopDate } from "@/lib/booking-time";
import { isMissingSale } from "@/lib/checked-out";
import { requireCheckoutShop } from "@/lib/checkout.server";
import { dayTotals } from "@/lib/day-totals";
import { dbError } from "@/lib/db-error";
import { ExpensesInput } from "@/lib/expenses.schemas";
import { addDueExpenses, loadExpenses } from "@/lib/expenses.server";
import { monthTotals } from "@/lib/month-totals";
import { lastDayOf, monthOf } from "@/lib/months";
import {
  loadOnlineBookings,
  loadPhoneFees,
  loadSales,
  shopDatesToInstants,
  shopTimeZone,
  type ShopDates,
} from "@/lib/sales-records.server";

type Client = SupabaseClient<Database>;

/** The API returns at most 1,000 rows at a time. */
const PAGE_SIZE = 1000;

/** One month's profit. A POST, because opening it adds the repeating expenses that are due. */
export const getMonthTotals = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => ExpensesInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireCheckoutShop(supabase, userId, data.shopId);
    await addDueExpenses(data.shopId);
    const timeZone = await shopTimeZone(supabase, data.shopId);
    const thisMonth = monthOf(toShopDate(new Date(), timeZone));
    const month = data.month ?? thisMonth;
    const dates = { first: `${month}-01`, last: lastDayOf(month) };

    const [sales, online, phoneFees, expenses, missingSales] = await Promise.all([
      loadSales(supabase, data.shopId, dates),
      loadOnlineBookings(supabase, data.shopId, dates, timeZone),
      loadPhoneFees(data.shopId, timeZone, dates),
      loadExpenses(supabase, data.shopId, month),
      countMissingSales(supabase, data.shopId, dates, timeZone),
    ]);
    const totals = monthTotals(dayTotals(sales, online, phoneFees), expenses);
    return { month, thisMonth, totals, missingSales };
  });

export type MonthMoney = Awaited<ReturnType<typeof getMonthTotals>>;

/** Completed appointments whose money isn't in the month, because nobody checked them out. */
async function countMissingSales(
  supabase: Client,
  shopId: string,
  dates: ShopDates,
  timeZone: string,
): Promise<number> {
  const { start, end } = shopDatesToInstants(dates, timeZone);
  let missing = 0;
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from("bookings")
      .select("price_cents, amount_paid_cents, sales(kind)")
      .eq("shop_id", shopId)
      .eq("status", "completed")
      .gte("starts_at", start)
      .lt("starts_at", end)
      .order("id")
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw dbError(error, "month-totals");
    missing += data.filter(isMissingSale).length;
    if (data.length < PAGE_SIZE) return missing;
  }
}
