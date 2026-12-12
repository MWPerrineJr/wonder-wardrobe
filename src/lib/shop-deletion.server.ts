import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";

type Admin = SupabaseClient<Database>;

const SHOP_IMAGES_BUCKET = "shop-images";
const LIST_PAGE_SIZE = 100;

// Child tables cleared before the shop row. Every foreign key to shops also
// cascades; deleting in this order matches the owner "Delete shop" button.
const SHOP_CHILD_TABLES = [
  "survey_invites",
  "bookings",
  "providers",
  "services",
  "customer_feedback",
  "feedback_reports",
  "comp_grants",
  "shop_hours",
  "shop_payout_accounts",
  "subscriptions",
] as const;

/**
 * Permanently delete a shop: its photos in storage, then every row. Service
 * role only. Used by the owner "Delete shop" button and the shop-lifecycle job.
 * Stripe billing records are not touched; they stay with Stripe as the
 * Privacy Policy describes.
 */
export async function deleteShopPermanently(admin: Admin, shopId: string): Promise<void> {
  await removeShopImages(admin, shopId);

  for (const table of SHOP_CHILD_TABLES) {
    const { error } = await admin.from(table).delete().eq("shop_id", shopId);
    if (error) throw new Error(`delete ${table} for shop ${shopId}: ${error.message}`);
  }
  const { error } = await admin.from("shops").delete().eq("id", shopId);
  if (error) throw new Error(`delete shop ${shopId}: ${error.message}`);
}

/** Uploads live under "<shopId>/" (profile image) and "<shopId>/portfolio/". */
async function removeShopImages(admin: Admin, shopId: string): Promise<void> {
  const bucket = admin.storage.from(SHOP_IMAGES_BUCKET);
  const paths = await listFilesUnder(admin, shopId);
  for (let i = 0; i < paths.length; i += LIST_PAGE_SIZE) {
    const { error } = await bucket.remove(paths.slice(i, i + LIST_PAGE_SIZE));
    if (error) throw new Error(`remove images for shop ${shopId}: ${error.message}`);
  }
}

async function listFilesUnder(admin: Admin, prefix: string): Promise<string[]> {
  const bucket = admin.storage.from(SHOP_IMAGES_BUCKET);
  const files: string[] = [];
  for (let offset = 0; ; offset += LIST_PAGE_SIZE) {
    const { data, error } = await bucket.list(prefix, { limit: LIST_PAGE_SIZE, offset });
    if (error) throw new Error(`list images under ${prefix}: ${error.message}`);
    for (const entry of data ?? []) {
      const path = `${prefix}/${entry.name}`;
      // Folders come back without an id.
      if (entry.id) files.push(path);
      else files.push(...(await listFilesUnder(admin, path)));
    }
    if (!data || data.length < LIST_PAGE_SIZE) return files;
  }
}
