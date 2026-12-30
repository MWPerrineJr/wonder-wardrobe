import type { SupabaseClient } from "@supabase/supabase-js";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import { allPages } from "@/lib/all-pages";
import { toShopDate } from "@/lib/booking-time";
import { clientKey } from "@/lib/clients";
import { dbError } from "@/lib/db-error";
import { requireOwnedShop } from "@/lib/owned-shop.server";
import { requireShopKind } from "@/lib/payments-request.server";
import { shopTimeZone } from "@/lib/sales-records.server";

type Client = SupabaseClient<Database>;

const shopId = z.string().uuid();
/** What `clientKey` makes: an account's id, or a walk-in's digits. */
const clientKeyInput = z.union([z.string().uuid(), z.string().regex(/^walkin:\d{0,30}$/)]);

/** Owners can only read this table, so the server writes with its own access (R11). */
async function serverClient(): Promise<Client> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

/** The app can't see whether a message was sent, so a tap on Email or Text is what counts. */
export const recordClientContact = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ shopId, clientKey: clientKeyInput }).parse(input))
  .handler(async ({ data, context }): Promise<{ id: string }> => {
    const { supabase, userId } = context;
    await requireOwnedShop(supabase, userId, data.shopId);
    await requireShopKind(data.shopId);
    const [bookingId, timeZone] = await Promise.all([
      latestBookingId(supabase, data.shopId, data.clientKey),
      shopTimeZone(supabase, data.shopId),
    ]);
    const { data: saved, error } = await (
      await serverClient()
    )
      .from("client_contacts")
      // A second tap on the same day gives back the first one's record, with its time.
      .upsert(
        {
          shop_id: data.shopId,
          booking_id: bookingId,
          contacted_on: toShopDate(new Date(), timeZone),
        },
        { onConflict: "booking_id,contacted_on" },
      )
      .select("id")
      .single();
    if (error) throw dbError(error, "client-contacts");
    return saved;
  });

/** For a tap that wasn't followed by a message. One that's already gone is fine: a double tap. */
export const undoClientContact = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ shopId, contactId: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data, context }): Promise<{ ok: true }> => {
    await requireOwnedShop(context.supabase, context.userId, data.shopId);
    await requireShopKind(data.shopId);
    const { error } = await (
      await serverClient()
    )
      .from("client_contacts")
      .delete()
      .eq("id", data.contactId)
      .eq("shop_id", data.shopId);
    if (error) throw dbError(error, "client-contacts");
    return { ok: true };
  });

/** A walk-in's number may be typed differently each time, so `clientKey` compares, not the query. */
async function latestBookingId(supabase: Client, shopId: string, key: string): Promise<string> {
  const bookings = await allPages("client-contacts", (from, to) => {
    const ofShop = supabase
      .from("bookings")
      .select("id, customer_id, customer_name, customer_phone, source")
      .eq("shop_id", shopId);
    const candidates = key.startsWith("walkin:")
      ? ofShop.eq("source", "walk_in")
      : ofShop.eq("customer_id", key);
    return candidates.order("starts_at", { ascending: false }).order("id").range(from, to);
  });
  const latest = bookings.find((booking) => clientKey(booking) === key);
  if (!latest) throw new Error("Client not found");
  return latest.id;
}
