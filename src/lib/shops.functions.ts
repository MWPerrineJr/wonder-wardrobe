import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { addDays, toInstant, toShopDate } from "@/lib/booking-time";
import { listedRenters } from "@/lib/booth-links.server";
import { dbError } from "@/lib/db-error";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { categorySchema } from "@/lib/categories";
import { isShopLive } from "@/lib/shop-live";
import { shopShownHere } from "@/lib/payments-request.server";
import type { Database } from "@/integrations/supabase/types";

function publicClient() {
  return createClient<Database>(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
  });
}

const SHOWN_SHOPS = 24;
// One API page. Past this many live shops, the newest may be missed; move the
// sort into list_live_shops then.
const LIVE_SHOPS_FETCH_CAP = 1000;

export const listPublicShops = createServerFn({ method: "GET" }).handler(async () => {
  const supabase = publicClient();
  // The hosted API can't sort a function's results (it names the column
  // "shops.created_at", which is out of scope), so sort here.
  const { data, error } = await supabase
    .rpc("list_live_shops")
    .select("id, slug, name, description, address, cover_image_url, categories, created_at")
    .limit(LIVE_SHOPS_FETCH_CAP);
  if (error) throw dbError(error, "shops");
  return (data ?? [])
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, SHOWN_SHOPS)
    .map(({ created_at: _createdAt, ...shop }) => shop);
});

export const getPublicShopBySlug = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => z.object({ slug: z.string().min(1) }).parse(input))
  .handler(async ({ data }) => {
    const supabase = publicClient();
    const { data: found, error } = await supabase
      .from("shops")
      .select(
        "id, slug, name, description, address, cover_image_url, categories, is_test, instagram_url, facebook_url, tiktok_url, x_url, youtube_url, website_url, contact_phone, whatsapp, social_links, cash_discount_basis_points",
      )
      .eq("slug", data.slug)
      .maybeSingle();
    if (error) throw dbError(error, "shops");
    // An offline shop, or the other kind of shop (R28), reads as not found, so its
    // details are not shown publicly.
    if (!found || !shopShownHere(found.is_test) || !(await isShopLive(supabase, found.id))) {
      return null;
    }
    const { is_test: _isTest, ...shop } = found;

    const { data: services, error: sErr } = await supabase
      .from("services")
      .select("id, name, description, duration_minutes, price_cents, category")
      .eq("shop_id", shop.id)
      .eq("is_active", true)
      .order("price_cents", { ascending: true });
    if (sErr) throw dbError(sErr, "shops");

    const { data: providers, error: pErr } = await supabase
      .from("providers")
      .select("id, display_name, specialties, avatar_url")
      .eq("shop_id", shop.id)
      .eq("is_active", true)
      .order("created_at", { ascending: true });
    if (pErr) throw dbError(pErr, "shops");

    const renters = await listedRenters(shop.id);
    return { shop, services: services ?? [], providers: providers ?? [], renters };
  });

export const getMyShops = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data: shops, error } = await supabase
      .from("shops")
      .select(
        "id, slug, name, is_test, description, address, timezone, cover_image_url, google_review_url, categories, prepay_mode, deposit_percent, cancel_free_hours, late_cancel_fee_percent, reschedule_allowed, reschedule_min_hours, tax_rate_thousandths, tax_services, tax_products, cash_discount_basis_points, instagram_url, facebook_url, tiktok_url, x_url, youtube_url, website_url, contact_phone, whatsapp, social_links, created_at",
      )
      .eq("owner_id", userId)
      .order("created_at", { ascending: true });
    if (error) throw dbError(error, "shops");

    const enriched = await Promise.all(
      (shops ?? []).map(async (s) => {
        const today = toShopDate(new Date(), s.timezone);
        const start = toInstant(today, "00:00", s.timezone).toISOString();
        const end = toInstant(addDays(today, 1), "00:00", s.timezone).toISOString();
        const [{ count: servicesCount }, { count: providersCount }, { count: todayBookings }] =
          await Promise.all([
            supabase
              .from("services")
              .select("id", { count: "exact", head: true })
              .eq("shop_id", s.id)
              .eq("is_active", true),
            supabase
              .from("providers")
              .select("id", { count: "exact", head: true })
              .eq("shop_id", s.id)
              .eq("is_active", true),
            supabase
              .from("bookings")
              .select("id", { count: "exact", head: true })
              .eq("shop_id", s.id)
              .gte("starts_at", start)
              .lt("starts_at", end),
          ]);
        return {
          ...s,
          services_count: servicesCount ?? 0,
          providers_count: providersCount ?? 0,
          today_bookings: todayBookings ?? 0,
        };
      }),
    );
    return enriched;
  });

export const getShopDetail = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ shopId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    // Owner-scoped: never return a shop the caller does not own.
    const { data: shop, error: shopError } = await supabase
      .from("shops")
      .select("id, slug, name, description, address, cover_image_url, categories")
      .eq("id", data.shopId)
      .eq("owner_id", userId)
      .maybeSingle();
    if (shopError) throw dbError(shopError, "shops");
    if (!shop) throw new Error("Shop not found");

    const { data: services, error: servicesError } = await supabase
      .from("services")
      .select("id, name, description, duration_minutes, price_cents, is_active, category")
      .eq("shop_id", data.shopId)
      .order("created_at", { ascending: true });
    if (servicesError) throw dbError(servicesError, "shops");

    return { shop, services: services ?? [] };
  });
