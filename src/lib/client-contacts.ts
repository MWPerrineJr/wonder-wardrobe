/** Who a shop contacted, and when (R11). Shared by server and UI. */
import { addDays } from "./booking-time.ts";
import { clientKey, type ClientBooking, type LastContact } from "./clients.ts";

/** How long a contacted client is left alone before they're listed as overdue again. */
export const CONTACTED_DAYS = 14;

type ContactRow = { id: string; booking_id: string; contacted_on: string };

/** Each client's newest contact, by `clientKey`. The contacts must be newest first. */
export function latestContacts(
  bookings: readonly (ClientBooking & { id: string })[],
  contacts: readonly ContactRow[],
): Map<string, LastContact> {
  const clientOf = new Map(bookings.map((booking) => [booking.id, clientKey(booking)]));
  const latest = new Map<string, LastContact>();
  for (const { id, booking_id, contacted_on } of contacts) {
    const key = clientOf.get(booking_id);
    if (key && !latest.has(key)) latest.set(key, { id, contactedOn: contacted_on });
  }
  return latest;
}

/** Both are dates on the shop's clock. */
export const isRecentContact = (contactedOn: string, today: string): boolean =>
  contactedOn >= addDays(today, -CONTACTED_DAYS);

export function contactedLabel(contactedOn: string, today: string): string {
  if (contactedOn === today) return "Contacted today";
  const sameYear = contactedOn.slice(0, 4) === today.slice(0, 4);
  // The date is already the shop's own, so no time zone is involved.
  const day = new Date(`${contactedOn}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: sameYear ? undefined : "numeric",
    timeZone: "UTC",
  });
  return `Contacted ${day}`;
}
