import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";
import { allPages } from "@/lib/all-pages";

type Client = SupabaseClient<Database>;

/** Money in, or out when it's less than zero, at a moment. */
export type Receipt = { at: string; cents: number };

/**
 * What the shop received from one moment until just before another: sales, voids and refunds at checkout, and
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
    allPages("analytics", (first, last) =>
      supabase
        .from("sales")
        .select("at:created_at, cents:due_cents")
        .eq("shop_id", shopId)
        .gte("created_at", from)
        .lt("created_at", until)
        .order("id")
        .range(first, last),
    ),
    allPages("analytics", (first, last) =>
      supabase
        .from("bookings")
        .select("at:paid_at, cents:amount_paid_cents")
        .eq("shop_id", shopId)
        .gte("paid_at", from)
        .lt("paid_at", until)
        .order("id")
        .range(first, last),
    ),
    allPages("analytics", (first, last) =>
      supabase
        .from("bookings")
        .select("at:refunded_at, cents:refunded_cents")
        .eq("shop_id", shopId)
        .gte("refunded_at", from)
        .lt("refunded_at", until)
        .order("id")
        .range(first, last),
    ),
  ]);
  const received = [...sales, ...paid, ...refunded.map((r) => ({ at: r.at, cents: -r.cents }))];
  // The date range already leaves out rows without a date.
  return received.map((r) => ({ at: r.at ?? "", cents: r.cents }));
}
