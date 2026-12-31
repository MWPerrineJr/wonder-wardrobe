import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";
import { configuredPaymentsEnv, missingModeSettings, type StripeEnv } from "@/lib/payments-env";
import { acceptsPaymentsMode } from "@/lib/payments-mode";
import { endPhoneWaits, sendOwedPhoneMoney } from "@/lib/phone-payment-stripe.server";
import { createStripeClient, getStripeErrorMessage } from "@/lib/stripe.server";

type Admin = SupabaseClient<Database>;

const SHOP_IMAGES_BUCKET = "shop-images";
const LIST_PAGE_SIZE = 100;

// Stripe statuses that can still produce a charge.
const CHARGEABLE_STATUSES = new Set([
  "trialing",
  "active",
  "past_due",
  "unpaid",
  "incomplete",
  "paused",
]);

// Child tables cleared before the shop row. Every foreign key to shops also
// cascades; deleting in this order matches the owner "Delete shop" button.
const SHOP_CHILD_TABLES = [
  "sales",
  "day_closings",
  "expenses",
  "repeating_expenses",
  "survey_invites",
  "bookings",
  "providers",
  "services",
  "customer_feedback",
  "feedback_reports",
  "comp_grants",
  "shop_hours",
  "shop_payout_accounts",
  "processing_fee_acceptances",
  "subscriptions",
] as const;

/**
 * Permanently delete a shop: end its Stripe subscription, remove its photos
 * in storage, then every row. Service role only. Used by "Delete shop",
 * "Delete my account" and the shop-lifecycle job. Stripe keeps its own billing
 * records, as the Privacy Policy describes.
 */
export async function deleteShopPermanently(admin: Admin, shopId: string): Promise<void> {
  // First, so a Stripe failure leaves the shop intact rather than billing an
  // owner for a shop that no longer exists.
  await finishPhonePayments(admin, shopId);
  await cancelShopSubscriptions(admin, shopId);
  await removeShopImages(admin, shopId);

  for (const table of SHOP_CHILD_TABLES) {
    const { error } = await admin.from(table).delete().eq("shop_id", shopId);
    if (error) throw new Error(`delete ${table} for shop ${shopId}: ${error.message}`);
  }
  const { error } = await admin.from("shops").delete().eq("id", shopId);
  if (error) throw new Error(`delete shop ${shopId}: ${error.message}`);
}

/** Closes open payment pages and sends clients what they're owed, while we still know of it. */
async function finishPhonePayments(admin: Admin, shopId: string): Promise<void> {
  await endPhoneWaits(admin, { shopId });
  const problem = await sendOwedPhoneMoney(admin, shopId);
  if (problem) throw new Error(`refund phone payments for shop ${shopId}: ${problem}`);
}

/**
 * End the shop's subscription now, without a refund (Cancellation Policy
 * sections 3 and 7). Stripe's cancel does not prorate or refund by default.
 */
async function cancelShopSubscriptions(admin: Admin, shopId: string): Promise<void> {
  const { data, error } = await admin
    .from("subscriptions")
    .select("stripe_subscription_id, status, environment")
    .eq("shop_id", shopId);
  if (error) throw new Error(`read subscriptions for shop ${shopId}: ${error.message}`);

  const configured = configuredPaymentsEnv();
  for (const sub of data ?? []) {
    if (!sub.stripe_subscription_id || !CHARGEABLE_STATUSES.has(sub.status)) continue;
    // Each subscription is cancelled in its own mode (R28). A live one must be
    // cancelled, which only the live deployment can do.
    const mode = sub.environment as StripeEnv;
    if (!acceptsPaymentsMode(mode, configured)) {
      throw new Error(`shop ${shopId} has a live subscription; delete it from the live app`);
    }
    if (missingModeSettings(mode).length > 0) {
      // Only sandbox can get here: a test subscription never charges real
      // money, so without the test-mode settings it may be left behind.
      console.warn("shop-deletion: test subscription left in Stripe", { shop_id: shopId });
      continue;
    }
    try {
      await createStripeClient(mode).subscriptions.cancel(sub.stripe_subscription_id);
    } catch (e) {
      // Already gone in Stripe is the outcome we want.
      if ((e as { code?: string }).code === "resource_missing") continue;
      throw new Error(`cancel subscription for shop ${shopId}: ${getStripeErrorMessage(e)}`);
    }
  }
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
