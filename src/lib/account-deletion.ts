/** Pure rules for "Delete my account", shared by the server and the account page. */

export const DELETE_CONFIRMATION_WORD = "DELETE";

export type AccountBooking = {
  shop_id: string;
  status: string;
  ends_at: string;
  hold_expires_at: string | null;
  source: string | null;
};

export type AccountDeletionSummary = {
  /** Shops the user owns; all are deleted with the account. */
  ownedShops: { id: string; name: string }[];
  /** Shops where the user is a provider; they are removed from each. */
  providerShops: { id: string; name: string }[];
  /** Upcoming appointments the user booked at other shops. */
  upcomingBookings: number;
};

/** A reason the user can fix themselves; its message is shown as is. */
export class AccountDeletionBlockedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AccountDeletionBlockedError";
  }
}

export function isDeletionConfirmed(typed: string): boolean {
  return typed.trim() === DELETE_CONFIRMATION_WORD;
}

/**
 * A booking the customer must cancel before deleting their account, so the
 * shop is told and any refund runs under the shop's policy. Bookings at the
 * user's own shops don't count (they are deleted with the shop), nor do
 * walk-ins, which a shop records against its owner, nor expired checkout holds.
 */
export function blocksAccountDeletion(
  booking: AccountBooking,
  ownedShopIds: ReadonlySet<string>,
  now: Date,
): boolean {
  if (ownedShopIds.has(booking.shop_id)) return false;
  if (booking.source === "walk_in") return false;
  if (booking.status !== "pending" && booking.status !== "confirmed") return false;
  if (booking.hold_expires_at && new Date(booking.hold_expires_at) <= now) return false;
  return new Date(booking.ends_at) > now;
}
