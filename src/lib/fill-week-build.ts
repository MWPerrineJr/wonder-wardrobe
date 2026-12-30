/** Who is overdue and who was contacted lately (spec R9, R11). Shared by the server and the demo. */
import { isRecentContact, type ContactResults } from "./client-contacts.ts";
import type { ClientSummary } from "./clients.ts";
import type { ContactedClient, Overdue } from "./fill-week.functions.ts";

const SHOWN_CLIENTS = 5;
/** A few more than are shown, in case some can't be contacted. */
const LOOKED_UP_CLIENTS = 10;

/** The first overdue clients who weren't contacted lately. Their emails are looked up next. */
export function clientsToContact(
  clients: readonly ClientSummary[],
  today: string,
): ClientSummary[] {
  const contactedKeys = new Set(recentlyContacted(clients, today).map((c) => c.key));
  return clients.filter((c) => c.lapsed && !contactedKeys.has(c.key)).slice(0, LOOKED_UP_CLIENTS);
}

export function overdueFrom(input: {
  clients: readonly ClientSummary[];
  /** From `clientsToContact`, with their emails. */
  candidates: readonly ClientSummary[];
  results: ContactResults;
  today: string;
}): Overdue {
  const { clients, candidates, results, today } = input;
  const contacted = recentlyContacted(clients, today);
  return {
    count: clients.filter((c) => c.lapsed).length,
    first: candidates
      .filter((c) => c.email || c.phone)
      .slice(0, SHOWN_CLIENTS)
      .map((c) => ({
        key: c.key,
        name: c.name,
        email: c.email,
        phone: c.phone,
        visits: c.visits,
        spentCents: c.total_spent_cents,
        daysSinceLastVisit: c.days_since_last_visit ?? 0,
      })),
    contacted: { count: contacted.length, latest: contacted.slice(0, SHOWN_CLIENTS) },
    results,
    today,
  };
}

/** Newest first, also those who weren't overdue or have booked since. */
function recentlyContacted(clients: readonly ClientSummary[], today: string): ContactedClient[] {
  return clients
    .flatMap(({ key, name, last_contact: contact }) =>
      contact && isRecentContact(contact.contactedOn, today)
        ? [{ key, name, contactId: contact.id, contactedOn: contact.contactedOn }]
        : [],
    )
    .sort((a, b) => b.contactedOn.localeCompare(a.contactedOn));
}
