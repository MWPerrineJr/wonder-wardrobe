import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";
import {
  AccountDeletionBlockedError,
  blocksAccountDeletion,
  type AccountDeletionSummary,
} from "@/lib/account-deletion";

type Admin = SupabaseClient<Database>;

/** What deleting this account will do, for the confirmation dialog. Service role only. */
export async function getAccountDeletionSummary(
  admin: Admin,
  userId: string,
  now = new Date(),
): Promise<AccountDeletionSummary> {
  const [shopsRes, providersRes, bookingsRes] = await Promise.all([
    admin.from("shops").select("id, name").eq("owner_id", userId),
    admin.from("providers").select("shop_id").eq("user_id", userId),
    admin
      .from("bookings")
      .select("shop_id, status, ends_at, hold_expires_at, source")
      .eq("customer_id", userId)
      .in("status", ["pending", "confirmed"])
      .gt("ends_at", now.toISOString()),
  ]);
  for (const res of [shopsRes, providersRes, bookingsRes]) {
    if (res.error) throw new Error(`account deletion summary: ${res.error.message}`);
  }

  const ownedShops = shopsRes.data ?? [];
  const ownedIds = new Set(ownedShops.map((s) => s.id));
  const providerShopIds = [
    ...new Set((providersRes.data ?? []).map((p) => p.shop_id).filter((id) => !ownedIds.has(id))),
  ];
  let providerShops: { id: string; name: string }[] = [];
  if (providerShopIds.length) {
    const { data, error } = await admin.from("shops").select("id, name").in("id", providerShopIds);
    if (error) throw new Error(`account deletion summary: ${error.message}`);
    providerShops = data ?? [];
  }

  const upcomingBookings = (bookingsRes.data ?? []).filter((b) =>
    blocksAccountDeletion(b, ownedIds, now),
  ).length;

  return { ownedShops, providerShops, upcomingBookings };
}

/**
 * Delete an account (Terms section 11, Cancellation Policy section 7, Privacy
 * Policy section 7): end each owned shop's subscription without a refund and
 * delete the shop, strip the person's details from other shops' records,
 * disconnect Google Calendar, then delete the login. Profile, roles and
 * provider seats go with the login by cascade. Service role only.
 *
 * Each step is safe to repeat, so a failure part-way can be retried.
 */
export async function deleteAccount(admin: Admin, userId: string): Promise<void> {
  const summary = await getAccountDeletionSummary(admin, userId);
  if (summary.upcomingBookings > 0) {
    throw new AccountDeletionBlockedError(
      "Cancel your upcoming appointments first, so each shop knows and any refund is handled.",
    );
  }

  const { deleteShopPermanently } = await import("@/lib/shop-deletion.server");
  for (const shop of summary.ownedShops) {
    await deleteShopPermanently(admin, shop.id);
  }

  const { error: anonymizeError } = await admin.rpc("anonymize_customer_records", {
    p_user_id: userId,
  });
  if (anonymizeError) throw new Error(`anonymize customer records: ${anonymizeError.message}`);

  const { disconnectCalendarForUser } = await import("@/server/googleCalendar.server");
  await disconnectCalendarForUser(userId);

  const { error: deleteError } = await admin.auth.admin.deleteUser(userId);
  if (deleteError) throw new Error(`delete login: ${deleteError.message}`);

  // Their places on other shops' teams went with the login, so those shops pay for one fewer.
  const { matchPlanAfterChange } = await import("@/lib/plan-barbers.server");
  for (const shop of summary.providerShops) await matchPlanAfterChange(admin, shop.id);
}
