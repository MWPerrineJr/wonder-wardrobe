# Intent: booth renters

Branch: `booth-renters` · Author: Michael (owner) · Date: 2026-12-31 · Status: accepted
Source: Michael, 2026-12-31, while choosing pay by phone (1c) as the next feature

## Problem

Some barbers and stylists rent a chair in someone else's shop. They're separate businesses: they set
their own prices and keep their own money. If the shop adds one to its Team tab, their deposits go to
the shop's payout account, their sales count as the shop's income, and they can't sign in.

A renter can already sign up and run their own shop in the app, with their own payouts and records.
But nothing connects it to the shop they work in, so a client looking at the barbershop's page
doesn't find them.

## Proposed outcome

A booth renter has their own account and their own shop. The two shops can be linked:

1. **The shop's owner invites a renter** from the Team tab, and sends them the link.
2. **The renter signs up or signs in**, sees which shop invited them, and accepts for their own shop.
3. **Clients find them:** the barbershop's page lists its renters under "Independent professionals here",
   each with a button to the renter's own booking page.
4. **Either side can end the link** at any time. Nothing else changes for either shop.

The renter's money, clients and appointments stay in their own shop. The barbershop's owner doesn't
see them, and the renter doesn't see the barbershop's.

## Current baseline

The owner adds the renter by name, as if they worked for the shop, or the two have unconnected pages.

## Affected users, data and systems

Shop owners, booth renters (who are owners too) and clients. One new kind of record: an invite and the
link it becomes. The Team tab, onboarding, the shop's public page, deleting a shop, the spec, and
perhaps the Terms and Privacy Policy.

## Constraints

- The link shows a button and nothing more. It gives neither owner access to the other's records.
- A renter is listed only after accepting, and only while their own shop is live (R3).
- Only a shop's owner can invite or accept for it, checked on the server.
- An invite link can't be guessed, works once, expires, and can be cancelled.
- The owner sends the invite themselves. The app sends no email.
- Test shops and real shops can't be linked (R28).
- Deleting either shop removes the link and leaves the other shop as it was.
- No change to how payments, bookings, sales or subscriptions work.
- No new dependencies.

## Not in this change

- Pay by phone and saved payment links (Square, Cash App, Venmo, PayPal): the next change, in its own
  pull request. It will work for renters because they're owners.
- Connecting a Square account
- A cheaper plan for renters. They pay the same price as any shop for now.
- Collecting booth rent
- Sign-in for providers who work for the shop, and their pay
- Moving a provider's past bookings or sales to their new shop
- Renters in the barbershop's "any provider" bookings or its walk-in page

## Success criteria

1. `scripts/check.sh` passes.
2. An owner makes an invite, a second owner accepts it, and the second shop appears on the first
   shop's page with a button that opens its own booking page.
3. A new person can open an invite, sign up, create their shop and accept, without asking for a new link.
4. An invite that was used, cancelled, has expired or was guessed links nothing, and says why in plain
   words without naming a shop to someone who guessed.
5. Someone who doesn't own the shop can't invite, accept, cancel or end a link for it.
6. After linking, neither owner can read the other's bookings, clients, sales, expenses or payouts.
7. A renter whose shop goes offline disappears from the page, and returns when it's live again.
8. Either side ends the link and the renter leaves the page. Both shops keep all their records.
9. A shop can't be linked to itself or twice to the same shop, and a test shop can't be linked to a
   real one.
10. Deleting either shop removes the link and nothing from the other shop.
11. By hand on a phone, light and dark: send an invite, accept it, and book with the renter from the
    barbershop's page.

## Open questions

None.

## Decisions

- 2026-12-31, Michael: a booth renter has their own account and shop, for privacy, instead of a
  sign-in inside the barbershop's account with separate payouts.
- 2026-12-31, Michael: build this first, then pay by phone.
- 2026-12-31, Michael: an invite lasts 14 days; a renter can be linked to more than one shop; the
  heading is "Independent professionals here".
