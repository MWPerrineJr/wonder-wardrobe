import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { accountantCsv } from "@/lib/accountant-csv";
import { addDueExpenses, loadExpenses } from "@/lib/expenses.server";
import { requireOwnedShop } from "@/lib/owned-shop.server";
import { requireShopKind } from "@/lib/payments-request.server";
import { loadPaidBookings, loadSales, shopTimeZone } from "@/lib/sales-records.server";

/**
 * All the shop's money as one file. An offline shop's owner can still take their records
 * (R33). A POST, because it adds the repeating expenses that are due.
 */
export const getAccountantFile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ shopId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }): Promise<{ csv: string; count: number }> => {
    const { supabase, userId } = context;
    await requireOwnedShop(supabase, userId, data.shopId);
    await requireShopKind(data.shopId);
    await addDueExpenses(data.shopId);
    const [sales, payments, expenses, timeZone] = await Promise.all([
      loadSales(supabase, data.shopId),
      loadPaidBookings(supabase, data.shopId),
      loadExpenses(supabase, data.shopId),
      shopTimeZone(supabase, data.shopId),
    ]);
    return accountantCsv({ sales, payments, expenses }, timeZone);
  });
