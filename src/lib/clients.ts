/** Pure CRM helpers shared by server and UI. */

export const LAPSED_DAYS = 45;

/** The day is a date on the shop's clock. */
export type LastContact = { id: string; contactedOn: string };

export type ClientSummary = {
  /** Unique row key: the account id, or `walkin:<phone>` for walk-ins. */
  key: string;
  customer_id: string;
  /** Walk-ins have no account of their own; they are identified by phone. */
  walk_in: boolean;
  /** Every way a walk-in's number was typed. Empty for an account. */
  walk_in_phones: string[];
  name: string;
  phone: string | null;
  email: string | null;
  first_visit: string | null;
  last_visit: string | null;
  next_visit: string | null;
  visits: number;
  no_shows: number;
  total_spent_cents: number;
  days_since_last_visit: number | null;
  lapsed: boolean;
  /** Null also when the contacts couldn't be read. */
  last_contact: LastContact | null;
};

export type ClientBooking = {
  /** NULL once the customer deleted their account. */
  customer_id: string | null;
  customer_name: string | null;
  customer_phone: string | null;
  source?: string | null;
};

type BookingRow = ClientBooking & { starts_at: string; status: string; price_cents: number };

/** Typed by hand at the shop, so "(210) 555-0142" and "+1 210 555 0142" must match. */
const phoneDigits = (phone: string): string =>
  phone.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");

/**
 * Who a booking is for: an account, or for a walk-in, the phone number, because the shop
 * owner's account holds the booking. Null once the account is deleted.
 */
export function clientKey(booking: ClientBooking): string | null {
  if (booking.customer_id === null) return null;
  return booking.source === "walk_in" && booking.customer_phone
    ? `walkin:${phoneDigits(booking.customer_phone)}`
    : booking.customer_id;
}

export const isVisit = (booking: { status: string }): boolean =>
  booking.status !== "cancelled" && booking.status !== "no_show";

export function summarizeClients(rows: BookingRow[], now: Date): ClientSummary[] {
  const map = new Map<string, ClientSummary>();
  for (const r of rows) {
    // A deleted account is no longer a client; the booking stays only in the
    // shop's totals (Privacy Policy section 7).
    const key = clientKey(r);
    if (r.customer_id === null || key === null) continue;
    let c = map.get(key);
    if (!c) {
      c = {
        key,
        customer_id: r.customer_id,
        walk_in: key !== r.customer_id,
        walk_in_phones: [],
        name: r.customer_name?.trim() || "Client",
        phone: r.customer_phone,
        email: null,
        first_visit: null,
        last_visit: null,
        next_visit: null,
        visits: 0,
        no_shows: 0,
        total_spent_cents: 0,
        days_since_last_visit: null,
        lapsed: false,
        last_contact: null,
      };
      map.set(key, c);
    }
    if (!c.phone && r.customer_phone) c.phone = r.customer_phone;
    if (c.walk_in && r.customer_phone && !c.walk_in_phones.includes(r.customer_phone)) {
      c.walk_in_phones.push(r.customer_phone);
    }
    const t = new Date(r.starts_at);
    if (r.status === "no_show") c.no_shows += 1;
    if (!isVisit(r)) continue;
    if (t > now) {
      if (!c.next_visit || t < new Date(c.next_visit)) c.next_visit = r.starts_at;
      continue;
    }
    c.visits += 1;
    if (r.status === "completed") c.total_spent_cents += r.price_cents;
    if (!c.first_visit || t < new Date(c.first_visit)) c.first_visit = r.starts_at;
    if (!c.last_visit || t > new Date(c.last_visit)) c.last_visit = r.starts_at;
  }
  for (const c of map.values()) {
    if (c.last_visit) {
      c.days_since_last_visit = Math.floor(
        (now.getTime() - new Date(c.last_visit).getTime()) / 86_400_000,
      );
      c.lapsed = !c.next_visit && c.days_since_last_visit >= LAPSED_DAYS;
    }
  }
  return [...map.values()].sort((a, b) => b.total_spent_cents - a.total_spent_cents);
}

export function recallMessage(clientName: string, shopName: string, bookUrl: string) {
  const first = clientName.split(" ")[0] || "there";
  return `Hi ${first}, it's been a while since your last visit at ${shopName} — we'd love to see you again! Book your next appointment here: ${bookUrl}`;
}
