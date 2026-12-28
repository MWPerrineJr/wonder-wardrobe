import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";
import { dbError } from "@/lib/db-error";
import { lastDayOf } from "@/lib/months";

type Client = SupabaseClient<Database>;

/** The API returns at most 1,000 rows at a time. */
const PAGE_SIZE = 1000;

/** Call only after checking the owner: the database adds one for each month due, once. */
export async function addDueExpenses(shopId: string): Promise<void> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { error } = await supabaseAdmin.rpc("add_repeating_expenses", { p_shop_id: shopId });
  if (error) throw dbError(error, "expenses");
}

/** Newest first, a page at a time, so a total is never cut short. Every expense without a month. */
export async function loadExpenses(supabase: Client, shopId: string, month?: string) {
  const page = (from: number) => {
    const query = supabase
      .from("expenses")
      .select("id, expense_date, category, supplier, note, amount_cents")
      .eq("shop_id", shopId);
    return (
      month ? query.gte("expense_date", `${month}-01`).lte("expense_date", lastDayOf(month)) : query
    )
      .order("expense_date", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id")
      .range(from, from + PAGE_SIZE - 1);
  };
  type Row = NonNullable<Awaited<ReturnType<typeof page>>["data"]>[number];
  const expenses: Row[] = [];
  for (;;) {
    const { data, error } = await page(expenses.length);
    if (error) throw dbError(error, "expenses");
    expenses.push(...data);
    if (data.length < PAGE_SIZE) return expenses;
  }
}
