import type { SupabaseClient } from "@supabase/supabase-js";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import {
  INVITE_PROBLEMS,
  inviteDaysLeft,
  inviteExpiry,
  inviteState,
  MAX_OPEN_INVITES,
  type InviteState,
} from "@/lib/booth-links";
import { dbError } from "@/lib/db-error";
import { requireOwnedShop } from "@/lib/owned-shop.server";
import { requireShopKind, shopShownHere } from "@/lib/payments-request.server";
import { isShopLive } from "@/lib/shop-live";

type Client = SupabaseClient<Database>;

const UNIQUE_VIOLATION = "23505";
const shopInput = z.object({ shopId: z.string().uuid() });

/** Nobody but the server can read or write booth_links: a row holds the invite's token (R36). */
async function serverClient(): Promise<Client> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

/** Only the shop's owner, and only from the site its kind of shop belongs to (R28). */
async function requireMyShop(context: { supabase: Client; userId: string }, shopId: string) {
  const shop = await requireOwnedShop(context.supabase, context.userId, shopId);
  await requireShopKind(shop.id);
  return shop;
}

export type BoothLinks = {
  renters: { linkId: string; name: string; isLive: boolean }[];
  invites: { linkId: string; token: string; daysLeft: number }[];
  hosts: { linkId: string; name: string }[];
};

/** A shop's renters and open invites, and the shops where its owner rents a chair. */
export const listBoothLinks = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => shopInput.parse(input))
  .handler(async ({ data, context }): Promise<BoothLinks> => {
    await requireMyShop(context, data.shopId);
    const admin = await serverClient();
    const [hosted, rented] = await Promise.all([
      admin
        .from("booth_links")
        .select("id, token, expires_at, renter:shops!booth_links_renter_shop_id_fkey(id, name)")
        .eq("host_shop_id", data.shopId)
        .order("created_at"),
      admin
        .from("booth_links")
        .select("id, host:shops!booth_links_host_shop_id_fkey(name)")
        .eq("renter_shop_id", data.shopId)
        .order("created_at"),
    ]);
    if (hosted.error) throw dbError(hosted.error, "booth-links");
    if (rented.error) throw dbError(rented.error, "booth-links");

    const now = new Date();
    const renters = await Promise.all(
      hosted.data.flatMap(({ id, renter }) =>
        renter
          ? [
              isShopLive(admin, renter.id).then((isLive) => ({
                linkId: id,
                name: renter.name,
                isLive,
              })),
            ]
          : [],
      ),
    );
    const invites = hosted.data
      .filter(({ renter }) => !renter)
      .map((row) => ({
        linkId: row.id,
        token: row.token,
        daysLeft: inviteDaysLeft(row.expires_at, now),
      }));
    return {
      renters,
      invites,
      hosts: rented.data.map(({ id, host }) => ({ linkId: id, name: host.name })),
    };
  });

export const createBoothInvite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => shopInput.parse(input))
  .handler(async ({ data, context }): Promise<{ linkId: string }> => {
    await requireMyShop(context, data.shopId);
    const admin = await serverClient();
    const now = new Date();
    const { count, error: countError } = await admin
      .from("booth_links")
      .select("id", { count: "exact", head: true })
      .eq("host_shop_id", data.shopId)
      .is("renter_shop_id", null)
      .gt("expires_at", now.toISOString());
    if (countError) throw dbError(countError, "booth-links");
    if ((count ?? 0) >= MAX_OPEN_INVITES) {
      throw new Error(
        `You have ${MAX_OPEN_INVITES} open invites. Cancel one before making another.`,
      );
    }
    const { data: saved, error } = await admin
      .from("booth_links")
      .insert({ host_shop_id: data.shopId, expires_at: inviteExpiry(now).toISOString() })
      .select("id")
      .single();
    if (error) throw dbError(error, "booth-links");
    return { linkId: saved.id };
  });

/** Cancels an invite, or ends a link from either side. Already gone is fine: that was the aim. */
export const removeBoothLink = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => shopInput.extend({ linkId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }): Promise<void> => {
    await requireMyShop(context, data.shopId);
    const { error } = await (
      await serverClient()
    )
      .from("booth_links")
      .delete()
      .eq("id", data.linkId)
      .or(`host_shop_id.eq.${data.shopId},renter_shop_id.eq.${data.shopId}`);
    if (error) throw dbError(error, "booth-links");
  });

/** The invite, its shop and whether it can be accepted here. A test shop's reads as unknown (R28). */
async function findInvite(admin: Client, token: string) {
  const { data, error } = await admin
    .from("booth_links")
    .select(
      "id, expires_at, accepted_at, host:shops!booth_links_host_shop_id_fkey(id, name, is_test)",
    )
    .eq("token", token)
    .maybeSingle();
  if (error) throw dbError(error, "booth-links");
  const invite = data && shopShownHere(data.host.is_test) ? data : null;
  return { invite, state: inviteState(invite, new Date()) };
}

export type BoothInvite =
  { state: "open"; hostName: string } | { state: Exclude<InviteState, "open"> };

/** What the invite page shows to anyone who has the link. */
export const getBoothInvite = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => z.object({ token: z.string().uuid() }).parse(input))
  .handler(async ({ data }): Promise<BoothInvite> => {
    const { invite, state } = await findInvite(await serverClient(), data.token);
    if (state !== "open") return { state };
    return { state, hostName: invite!.host.name };
  });

export const acceptBoothInvite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => shopInput.extend({ token: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }): Promise<{ isLive: boolean }> => {
    await requireMyShop(context, data.shopId);
    const admin = await serverClient();
    const { invite, state } = await findInvite(admin, data.token);
    if (!invite || state !== "open") {
      throw new Error(INVITE_PROBLEMS[state === "open" ? "unknown" : state]);
    }
    if (invite.host.id === data.shopId) {
      throw new Error("This invite is from the same shop. Choose another one.");
    }

    // Checked again in the update itself, so two people accepting at once can't both get it.
    const now = new Date().toISOString();
    const { data: accepted, error } = await admin
      .from("booth_links")
      .update({ renter_shop_id: data.shopId, accepted_at: now })
      .eq("id", invite.id)
      .is("renter_shop_id", null)
      .gt("expires_at", now)
      .select("id")
      .maybeSingle();
    if (error?.code === UNIQUE_VIOLATION) throw new Error("These two shops are already linked.");
    if (error) throw dbError(error, "booth-links");
    if (!accepted) throw new Error(INVITE_PROBLEMS.used);
    return { isLive: await isShopLive(admin, data.shopId) };
  });
