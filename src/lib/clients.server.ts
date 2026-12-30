/** Loads a shop's clients. The Clients tab and the analytics page share it (R9, R11). */
import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";
import { allPages } from "@/lib/all-pages";
import { latestContacts } from "@/lib/client-contacts";
import { summarizeClients, type ClientSummary } from "@/lib/clients";

/**
 * Highest spending first, with when each was last contacted, but without emails. Also what they
 * were made from, for what came of the contacts.
 */
export async function loadClients(supabase: SupabaseClient<Database>, shopId: string) {
  const [bookings, contacts] = await Promise.all([
    loadBookings(supabase, shopId),
    loadContacts(supabase, shopId),
  ]);
  const clients = summarizeClients(bookings, new Date());
  const latest = latestContacts(bookings, contacts);
  for (const client of clients) client.last_contact = latest.get(client.key) ?? null;
  return { clients, bookings, contacts };
}

function loadBookings(supabase: SupabaseClient<Database>, shopId: string) {
  return allPages("clients", (from, to) =>
    supabase
      .from("bookings")
      .select(
        "id, customer_id, customer_name, customer_phone, starts_at, created_at, status, payment_status, price_cents, source",
      )
      .eq("shop_id", shopId)
      .order("starts_at", { ascending: false })
      .order("id")
      .range(from, to),
  );
}

/** Newest first. The clients matter more than when they were contacted, so an error isn't passed on. */
async function loadContacts(supabase: SupabaseClient<Database>, shopId: string) {
  try {
    return await allPages("client-contacts", (from, to) =>
      supabase
        .from("client_contacts")
        .select("id, booking_id, contacted_on, created_at")
        .eq("shop_id", shopId)
        .order("contacted_on", { ascending: false })
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to),
    );
  } catch {
    // dbError has already logged it.
    return [];
  }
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
