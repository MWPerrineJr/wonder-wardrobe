/** Who a shop contacted, and when (R11). Shared by server and UI. */
import { addDays, toShopDate } from "./booking-time.ts";
import {
  clientKey,
  isVisit,
  summarizeClients,
  type ClientBooking,
  type ClientSummary,
  type LastContact,
} from "./clients.ts";

/** How long a contacted client is left alone before they're listed as overdue again. */
export const CONTACTED_DAYS = 14;
/** How long a contacted client has to book for it to count as a result. */
const BOOKING_DAYS = 30;
/** How far back the results go. */
const RESULTS_DAYS = 90;

export type ContactRow = { id: string; booking_id: string; contacted_on: string };

export type ResultBooking = ClientBooking & {
  id: string;
  created_at: string;
  status: string;
  payment_status: string;
  price_cents: number;
};

export type ContactResults = {
  clients: number;
  booked: number;
  /** The list price of the first booking each of them made after a contact. */
  worthCents: number;
  /** Not booked, but contacted so lately that they still may. */
  waiting: number;
};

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

/** Highest spending first, with when each was last contacted. The contacts must be newest first. */
export function clientsWithContacts(
  bookings: readonly (ResultBooking & { starts_at: string })[],
  contacts: readonly ContactRow[],
  now: Date,
): ClientSummary[] {
  const latest = latestContacts(bookings, contacts);
  return summarizeClients([...bookings], now).map((client) => ({
    ...client,
    last_contact: latest.get(client.key) ?? null,
  }));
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

/**
 * What came of the contacts in the last 90 days, counting each client once. It says who booked
 * after a contact, not because of it. A booking that still waits for its payment may never be
 * finished, so it doesn't count yet.
 */
export function contactResults(
  bookings: readonly ResultBooking[],
  contacts: readonly (ContactRow & { created_at: string })[],
  { today, timeZone }: { today: string; timeZone: string },
): ContactResults {
  const recent = contacts.filter((c) => c.contacted_on >= addDays(today, -RESULTS_DAYS));
  const clientOf = new Map(bookings.map((booking) => [booking.id, clientKey(booking)]));
  const contactsOf = byClient(recent, (contact) => clientOf.get(contact.booking_id) ?? null);
  const kept = bookings.filter((b) => isVisit(b) && b.payment_status !== "awaiting_payment");
  const bookingsOf = byClient(kept, clientKey);

  const results: ContactResults = { clients: 0, booked: 0, worthCents: 0, waiting: 0 };
  for (const [key, theirs] of contactsOf) {
    results.clients += 1;
    const [first] = (bookingsOf.get(key) ?? [])
      .filter((booking) => theirs.some((contact) => bookedAfter(booking, contact, timeZone)))
      .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
    if (first) {
      results.booked += 1;
      results.worthCents += first.price_cents;
    } else if (theirs.some((contact) => today <= addDays(contact.contacted_on, BOOKING_DAYS))) {
      results.waiting += 1;
    }
  }
  return results;
}

/** Leaves out rows that lead to nobody, because the account was deleted. */
function byClient<Row>(rows: readonly Row[], keyOf: (row: Row) => string | null) {
  const groups = new Map<string, Row[]>();
  for (const row of rows) {
    const key = keyOf(row);
    if (key !== null) groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  return groups;
}

const bookedAfter = (
  booking: { created_at: string },
  contact: { created_at: string; contacted_on: string },
  timeZone: string,
): boolean =>
  Date.parse(booking.created_at) > Date.parse(contact.created_at) &&
  toShopDate(booking.created_at, timeZone) <= addDays(contact.contacted_on, BOOKING_DAYS);

/** Says "after", never "because": some would have come back anyway. */
export function contactResultsText(
  { clients, booked, waiting }: Omit<ContactResults, "worthCents">,
  worth: string,
): string {
  const contacted = `In the last ${RESULTS_DAYS} days you contacted ${clients} ${clients === 1 ? "client" : "clients"}.`;
  const within = `within ${BOOKING_DAYS} days after that`;
  const outcome =
    booked > 0
      ? `${booked} booked ${within}, worth ${worth} at list prices.`
      : `No bookings ${within}${waiting > 0 ? " yet" : ""}.`;
  if (waiting === 0) return `${contacted} ${outcome}`;
  const more = booked > 0 ? " more" : "";
  return `${contacted} ${outcome} ${waiting}${more} still ${waiting === 1 ? "has" : "have"} time.`;
}
