import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import { dbError } from "@/lib/db-error";

export type { ClientSummary } from "@/lib/clients";

async function assertShopOwner(supabase: SupabaseClient<Database>, shopId: string, userId: string) {
  const { data, error } = await supabase
    .from("shops")
    .select("id, name, slug")
    .eq("id", shopId)
    .eq("owner_id", userId)
    .maybeSingle();
  if (error) throw dbError(error, "clients");
  if (!data) throw new Error("Shop not found");
  return data as { id: string; name: string; slug: string };
}

export const listClients = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ shopId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertShopOwner(context.supabase, data.shopId, context.userId);
    const { addEmails, loadClients } = await import("@/lib/clients.server");
    const { clients } = await loadClients(context.supabase, data.shopId);
    await addEmails(clients.slice(0, 500));
    return clients;
  });

export const getClientDetail = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        shopId: z.string().uuid(),
        customerId: z.string().uuid(),
        walkInPhones: z.array(z.string().max(30)).max(50).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertShopOwner(context.supabase, data.shopId, context.userId);
    let bq = context.supabase
      .from("bookings")
      .select(
        "id, starts_at, status, price_cents, notes, service:services(name), provider:providers(display_name)",
      )
      .eq("shop_id", data.shopId)
      .eq("customer_id", data.customerId);
    // Walk-ins are stored under the shop account; isolate them by phone.
    const isWalkIn = !!data.walkInPhones?.length;
    bq = isWalkIn
      ? bq.eq("source", "walk_in").in("customer_phone", data.walkInPhones ?? [])
      : bq.eq("source", "online");
    const [bookings, notes] = await Promise.all([
      bq.order("starts_at", { ascending: false }).limit(200),
      isWalkIn
        ? Promise.resolve({
            data: [] as { id: string; body: string; created_at: string }[],
            error: null,
          })
        : context.supabase
            .from("client_notes")
            .select("id, body, created_at")
            .eq("shop_id", data.shopId)
            .eq("customer_id", data.customerId)
            .order("created_at", { ascending: false }),
    ]);
    if (bookings.error) throw dbError(bookings.error, "clients");
    if (notes.error) throw dbError(notes.error, "clients");
    return {
      bookings: (bookings.data ?? []).map((b) => ({
        id: b.id as string,
        starts_at: b.starts_at as string,
        status: b.status as string,
        price_cents: b.price_cents as number,
        notes: b.notes as string | null,
        service: (b.service?.name ?? null) as string | null,
        provider: (b.provider?.display_name ?? null) as string | null,
      })),
      notes: notes.data ?? [],
    };
  });

export const addClientNote = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        shopId: z.string().uuid(),
        customerId: z.string().uuid(),
        body: z.string().trim().min(1).max(2000),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("client_notes")
      .insert({
        shop_id: data.shopId,
        customer_id: data.customerId,
        author_id: context.userId,
        body: data.body,
      })
      .select("id, body, created_at")
      .single();
    if (error) throw dbError(error, "clients");
    return row;
  });

export const deleteClientNote = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ noteId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("client_notes").delete().eq("id", data.noteId);
    if (error) throw dbError(error, "clients");
    return { ok: true };
  });

export const setFeedbackQuarantine = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ id: z.string().uuid(), quarantined: z.boolean() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("customer_feedback")
      // owner_reviewed_at stops the AI check from overriding this decision later.
      .update({ is_quarantined: data.quarantined, owner_reviewed_at: new Date().toISOString() })
      .eq("id", data.id)
      .select("id")
      .maybeSingle();
    if (error) throw dbError(error, "feedback");
    if (!row) throw new Error("Feedback not found");
    return row;
  });
