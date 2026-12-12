// What the daily shop-lifecycle job does to one shop. Pure, so the rules in the
// Cancellation Policy (offline at once, reminder, deletion after a wait) are
// tested without a database.
import { SHOP_DELETION_GRACE_DAYS } from "./legal.ts";

const DAY_MS = 24 * 60 * 60 * 1000;

// Days before deletion that the reminder email goes out.
export const DELETION_REMINDER_DAYS = 7;

export type LifecycleShop = {
  isLive: boolean;
  offlineSince: string | null;
  offlineNoticeSentAt: string | null;
  deletionReminderSentAt: string | null;
};

export type LifecycleAction =
  | "restore" // live again: clear the offline markers
  | "mark_offline" // just found offline: record it and email the owner
  | "send_offline_notice" // offline, but the first email has not gone out yet
  | "send_reminder"
  | "delete"
  | "none";

export function deletionDate(offlineSince: string): Date {
  return new Date(new Date(offlineSince).getTime() + SHOP_DELETION_GRACE_DAYS * DAY_MS);
}

export function nextLifecycleAction(shop: LifecycleShop, now: Date = new Date()): LifecycleAction {
  if (shop.isLive) return shop.offlineSince ? "restore" : "none";
  if (!shop.offlineSince) return "mark_offline";
  // Never delete a shop whose owner was not told it would happen.
  if (!shop.offlineNoticeSentAt) return "send_offline_notice";

  const deleteAt = deletionDate(shop.offlineSince).getTime();
  if (now.getTime() >= deleteAt) return "delete";
  const remindAt = deleteAt - DELETION_REMINDER_DAYS * DAY_MS;
  if (!shop.deletionReminderSentAt && now.getTime() >= remindAt) return "send_reminder";
  return "none";
}

/** Deletion runs only when SHOP_DELETION_ENABLED is exactly "true"; otherwise it is logged. */
export function isShopDeletionEnabled(value: string | undefined): boolean {
  return value?.trim().toLowerCase() === "true";
}
