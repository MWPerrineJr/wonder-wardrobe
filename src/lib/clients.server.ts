/** Loads a shop's clients. The Clients tab and the analytics page share it (R9, R11). */
import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";
import { allPages } from "@/lib/all-pages";
import { summarizeClients, type ClientSummary } from "@/lib/clients";

/** Highest spending first, without emails. */
export async function loadClients(
  supabase: SupabaseClient<Database>,
  shopId: string,
): Promise<ClientSummary[]> {
  const rows = await allPages("clients", (from, to) =>
    supabase
      .from("bookings")
      .select("customer_id, customer_name, customer_phone, starts_at, status, price_cents, source")
      .eq("shop_id", shopId)
      .order("starts_at", { ascending: false })
      .order("id")
      .range(from, to),
  );
  return summarizeClients(rows, new Date());
}

/**
 * Emails live on the sign-in account, which only the server can read: call this only after
 * checking that the shop is the user's.
 */
export async function addEmails(clients: readonly ClientSummary[]): Promise<void> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  await Promise.all(
    clients
      .filter((c) => !c.walk_in)
      .map(async (c) => {
        const { data } = await supabaseAdmin.auth.admin.getUserById(c.customer_id);
        c.email = data?.user?.email ?? null;
      }),
  );
}
