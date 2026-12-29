# Intent: remember who was contacted

Branch: `remember-contacted` · Author: Michael (owner) · Date: 2026-12-29 · Status: accepted
Source: analytics review, 2026-12-29; "next after this change" in the unmerged `rebooking-due-for-visit` intent

## Problem

The analytics page tells an owner which clients are overdue, with Email and Text buttons. The app
then forgets. The client stays at the top of the list until they book, so they can be messaged twice,
and the next clients on the list are never shown. The owner also can't tell whether contacting
anyone was worth the time.

## Proposed outcome

An owner can:

1. **See who they already contacted**, on the analytics page and in the Clients tab.
2. **Work down the list:** someone contacted makes room for the next overdue client.
3. **Undo** a tap that wasn't followed by a message.
4. **See what came of it:** how many contacted clients booked afterwards, and for how much.

## Decision this supports (data / model work)

Who to contact this week, and whether it's worth doing again. Looked at about weekly.

## Problem type (data / model work)

Descriptive. The page says clients booked **after** being contacted, not **because** of it: some
would have come back anyway.

## Current baseline

Overdue clients: no visit in 45 days and nothing booked, highest spending first, the first five
shown. Nothing about contacting them is saved.

## Cost of being wrong (data / model work)

- Marked as contacted, but no message was sent: a client is missed for 14 days. Undo limits this.
- Not marked, but a message was sent: the client may get a second one, as happens today.
- Too many bookings counted: the owner spends time on messages that don't work.

## Affected users, data and systems

Shop owners. Clients only through what the owner sends. One new table, linked to `bookings`. The
overdue list, the Clients tab, the spec and the Privacy Policy.

## Constraints

- The owner sends every message from their own email or text app. The app sends none (AGENTS.md).
- The app can't know whether a message was sent, so it says "Contacted" and never "Sent".
- Only the shop's owner can record, undo or see this, checked on the server.
- No name, phone number, email address or message text is stored.
- After "Delete my account", nothing links the record to the person.
- Opening the email or text app must never wait for, or fail because of, saving the record.
- No new dependencies and no AI calls.

## Not in this change

- Messages sent by the app, or replies
- Changing when someone is overdue: the 45 days, or a gap for each service
- A comparison with clients who weren't contacted
- The changes to the charts: a separate change

## Success criteria

1. `scripts/check.sh` passes.
2. Tapping Email or Text records the client as contacted, once per day at most.
3. A client contacted in the last 14 days isn't among the overdue clients to contact, and the next
   one is. After 14 days without a booking they're back.
4. Undo removes the record, and the client is back in the list.
5. A client counts as booked only when a booking that isn't cancelled or a no-show was made after the
   contact and within 30 days. Each client counts once.
6. Walk-ins, who have no account, work the same way.
7. After a client deletes their account, no contact record leads to them.
8. Someone who isn't the shop's owner can't record, undo or read a contact.
9. By hand on a phone: the text app opens with the message filled in, and the client is marked when
   the owner comes back to the page.

## Open questions

The wording of the privacy line (plan.md, choice 7): Michael approves it before the merge.

## Decisions

- 2026-12-29, Michael: a contacted client is back in the list after 14 days, has 30 days to book, and
  the results cover the last 90 days.
