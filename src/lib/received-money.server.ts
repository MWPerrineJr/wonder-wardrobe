import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";
import { dbError } from "@/lib/db-error";

type Client = SupabaseClient<Database>;

/** Money in, or out when it's less than zero, at a moment. */
export type Receipt = { at: string; cents: number };

/** The API returns at most 1,000 rows at a time. */
const PAGE_SIZE = 1000;

/**
 * What the shop received between two moments: sales, voids and refunds at checkout, and
 * online payments and refunds on the day each was made (R32). A deposit is counted once,
 * from its booking; a sale holds only what was paid at checkout.
 */
export async function loadReceipts(
  supabase: Client,
  shopId: string,
  start: Date,
  end: Date,
): Promise<Receipt[]> {
  const from = start.toISOString();
  const until = end.toISOString();
  const [sales, paid, refunded] = await Promise.all([
    allPages((first) =>
      supabase
        .from("sales")
        .select("at:created_at, cents:due_cents")
        .eq("shop_id", shopId)
        .gte("created_at", from)
        .lte("created_at", until)
        .order("id")
        .range(first, first + PAGE_SIZE - 1),
    ),
    allPages((first) =>
      supabase
        .from("bookings")
        .select("at:paid_at, cents:amount_paid_cents")
        .eq("shop_id", shopId)
        .gte("paid_at", from)
        .lte("paid_at", until)
        .order("id")
        .range(first, first + PAGE_SIZE - 1),
    ),
    allPages((first) =>
      supabase
        .from("bookings")
        .select("at:refunded_at, cents:refunded_cents")
        .eq("shop_id", shopId)
        .gte("refunded_at", from)
        .lte("refunded_at", until)
        .order("id")
        .range(first, first + PAGE_SIZE - 1),
    ),
  ]);
  return [...sales, ...paid, ...refunded.map((r) => ({ at: r.at, cents: -r.cents }))];
}

type Page = { data: { at: string | null; cents: number }[] | null; error: unknown };

async function allPages(loadPage: (first: number) => PromiseLike<Page>): Promise<Receipt[]> {
  const receipts: Receipt[] = [];
  for (;;) {
    const { data, error } = await loadPage(receipts.length);
    if (error || !data) throw dbError(error, "analytics");
    // The date range already leaves out rows without a date.
    receipts.push(...data.map((row) => ({ at: row.at ?? "", cents: row.cents })));
    if (data.length < PAGE_SIZE) return receipts;
  }
}
