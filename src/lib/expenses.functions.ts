import type { SupabaseClient } from "@supabase/supabase-js";
import { createServerFn } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import { toShopDate } from "@/lib/booking-time";
import { requireCheckoutShop } from "@/lib/checkout.server";
import { dbError } from "@/lib/db-error";
import {
  AddExpenseInput,
  AddRepeatingExpenseInput,
  ChangeExpenseInput,
  ChangeRepeatingExpenseInput,
  DeleteExpenseInput,
  ExpensesInput,
  StopRepeatingExpenseInput,
} from "@/lib/expenses.schemas";
import { lastDayOf, monthOf } from "@/lib/months";

type Client = SupabaseClient<Database>;

/** The API returns at most 1,000 rows at a time. */
const PAGE_SIZE = 1000;

const GONE = "That expense is no longer there. Refresh the page.";

/** Owners can only read these tables, so the server writes with its own access (R33). */
async function serverClient(): Promise<Client> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

/** One month's expenses. A POST, because opening it adds the repeating ones that are due. */
export const getExpenses = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => ExpensesInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireCheckoutShop(supabase, userId, data.shopId);
    await addDueExpenses(data.shopId);
    const today = await shopToday(supabase, data.shopId);
    const month = data.month ?? monthOf(today);
    const [expenses, repeating] = await Promise.all([
      loadExpenses(supabase, data.shopId, month),
      supabase
        .from("repeating_expenses")
        .select("id, category, supplier, amount_cents, day_of_month, start_month")
        .eq("shop_id", data.shopId)
        .order("day_of_month")
        .order("created_at"),
    ]);
    if (repeating.error) throw dbError(repeating.error, "expenses");
    return { today, month, expenses, repeating: repeating.data };
  });

export type MonthExpenses = Awaited<ReturnType<typeof getExpenses>>;

export const addExpense = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => AddExpenseInput.parse(input))
  .handler(async ({ data, context }): Promise<{ id: string }> => {
    await requireCheckoutShop(context.supabase, context.userId, data.shopId);
    await requirePastDate(context.supabase, data.shopId, data.date);
    const { data: saved, error } = await (
      await serverClient()
    )
      .from("expenses")
      .insert({
        shop_id: data.shopId,
        expense_date: data.date,
        category: data.category,
        supplier: data.supplier,
        note: data.note,
        amount_cents: data.amountCents,
      })
      .select("id")
      .single();
    if (error) throw dbError(error, "expenses");
    return saved;
  });

export const changeExpense = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => ChangeExpenseInput.parse(input))
  .handler(async ({ data, context }): Promise<{ id: string }> => {
    await requireCheckoutShop(context.supabase, context.userId, data.shopId);
    await requirePastDate(context.supabase, data.shopId, data.date);
    const { data: saved, error } = await (
      await serverClient()
    )
      .from("expenses")
      .update({
        expense_date: data.date,
        category: data.category,
        supplier: data.supplier,
        note: data.note,
        amount_cents: data.amountCents,
      })
      .eq("id", data.expenseId)
      .eq("shop_id", data.shopId)
      .select("id")
      .maybeSingle();
    if (error) throw dbError(error, "expenses");
    if (!saved) throw new Error(GONE);
    return saved;
  });

export const deleteExpense = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => DeleteExpenseInput.parse(input))
  .handler(async ({ data, context }): Promise<{ id: string }> => {
    await requireCheckoutShop(context.supabase, context.userId, data.shopId);
    const { data: deleted, error } = await (
      await serverClient()
    )
      .from("expenses")
      .delete()
      .eq("id", data.expenseId)
      .eq("shop_id", data.shopId)
      .select("id")
      .maybeSingle();
    if (error) throw dbError(error, "expenses");
    if (!deleted) throw new Error(GONE);
    return deleted;
  });

/** The months already due are added when the page loads its expenses again. */
export const addRepeatingExpense = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => AddRepeatingExpenseInput.parse(input))
  .handler(async ({ data, context }): Promise<{ id: string }> => {
    await requireCheckoutShop(context.supabase, context.userId, data.shopId);
    const { data: saved, error } = await (
      await serverClient()
    )
      .from("repeating_expenses")
      .insert({
        shop_id: data.shopId,
        category: data.category,
        supplier: data.supplier,
        amount_cents: data.amountCents,
        day_of_month: Number(data.startDate.slice(8)),
        start_month: `${monthOf(data.startDate)}-01`,
      })
      .select("id")
      .single();
    if (error) throw dbError(error, "expenses");
    return saved;
  });

export const changeRepeatingExpense = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => ChangeRepeatingExpenseInput.parse(input))
  .handler(async ({ data, context }): Promise<{ id: string }> => {
    await requireCheckoutShop(context.supabase, context.userId, data.shopId);
    // First, so the months already due keep the old amount.
    await addDueExpenses(data.shopId);
    const { data: saved, error } = await (
      await serverClient()
    )
      .from("repeating_expenses")
      .update({
        category: data.category,
        supplier: data.supplier,
        amount_cents: data.amountCents,
        day_of_month: data.dayOfMonth,
      })
      .eq("id", data.repeatingId)
      .eq("shop_id", data.shopId)
      .select("id")
      .maybeSingle();
    if (error) throw dbError(error, "expenses");
    if (!saved) throw new Error(GONE);
    return saved;
  });

/** Ends the repeat. The expenses it added stay. */
export const stopRepeatingExpense = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => StopRepeatingExpenseInput.parse(input))
  .handler(async ({ data, context }): Promise<{ id: string }> => {
    await requireCheckoutShop(context.supabase, context.userId, data.shopId);
    // First, so the months already due aren't lost.
    await addDueExpenses(data.shopId);
    const { data: stopped, error } = await (
      await serverClient()
    )
      .from("repeating_expenses")
      .delete()
      .eq("id", data.repeatingId)
      .eq("shop_id", data.shopId)
      .select("id")
      .maybeSingle();
    if (error) throw dbError(error, "expenses");
    if (!stopped) throw new Error(GONE);
    return stopped;
  });

/** Call only after checking the owner: the database adds one for each month due, once. */
async function addDueExpenses(shopId: string): Promise<void> {
  const { error } = await (
    await serverClient()
  ).rpc("add_repeating_expenses", { p_shop_id: shopId });
  if (error) throw dbError(error, "expenses");
}

async function shopToday(supabase: Client, shopId: string): Promise<string> {
  const { data, error } = await supabase.from("shops").select("timezone").eq("id", shopId).single();
  if (error) throw dbError(error, "expenses");
  return toShopDate(new Date(), data.timezone);
}

async function requirePastDate(supabase: Client, shopId: string, date: string): Promise<void> {
  if (date > (await shopToday(supabase, shopId))) throw new Error("That day hasn't happened yet.");
}

/** Newest first, a page at a time, so a total is never cut short. */
async function loadExpenses(supabase: Client, shopId: string, month: string) {
  const page = (from: number) =>
    supabase
      .from("expenses")
      .select("id, expense_date, category, supplier, note, amount_cents")
      .eq("shop_id", shopId)
      .gte("expense_date", `${month}-01`)
      .lte("expense_date", lastDayOf(month))
      .order("expense_date", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id")
      .range(from, from + PAGE_SIZE - 1);
  type Row = NonNullable<Awaited<ReturnType<typeof page>>["data"]>[number];
  const expenses: Row[] = [];
  for (;;) {
    const { data, error } = await page(expenses.length);
    if (error) throw dbError(error, "expenses");
    expenses.push(...data);
    if (data.length < PAGE_SIZE) return expenses;
  }
}
