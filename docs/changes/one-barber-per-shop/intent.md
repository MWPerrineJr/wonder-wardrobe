# Intent: one barber per shop

Branch: `one-barber-per-shop` · Author: Michael (owner) · Date: 2026-12-31 · Status: accepted
Source: stakeholder request

## Problem

The app lets a shop have a team, bills it by the barber, and links booth renters to a host shop.
Michael's customers are independent barbers. For them this is extra screens, a price that needs
explaining, and questions about who pays for whom.

## Proposed outcome

One barber, one shop, one plan: **$120 a month or $1,000 a year.** "Each barber is independent, and
multiple barbers in one location is a separate entity" (Michael, 2026-12-31): barbers who share a
location each have their own account, page, clients, money and plan. The app doesn't connect them.

## Current baseline

On `main`, not all published: teams of any size, one price per barber (#52), booth renter invites
(#48 to #50). The published site has teams and the older plans.

## Affected users, data and systems

Shop owners; clients booking or walking in; Stripe subscriptions; the Team, Billing, booking, walk-in,
shop, owners and demo pages; the Terms and Cancellation Policy; one database rule.

## Constraints

- No appointment, sale, client, provider or shop is deleted.
- Nobody pays more than today.
- The database enforces the rule, not only the screens.
- No new dependencies.

## Not in this change

- Deleting the `booth_links` table or old providers' records.
- Stopping one person from owning several shops. Each shop has its own plan, as today.
- Anything that connects barbers at one location, such as a shared page.

## Success criteria

1. `scripts/check.sh` passes.
2. A shop can't have two barbers taking bookings, whichever way it's tried.
3. Checkout, Billing and Stripe always say one plan at $120 or $1,000, with no count.
4. A client books or walks in without choosing a barber, and the appointment is that barber's.
5. No page mentions a team or booth renters, and an old invite link says the page doesn't exist.
6. Past appointments, sales and reports of a barber who no longer takes bookings are unchanged.
7. The demo shows one independent barber.

## Open questions

- Settled 2026-12-31: no shop on the live database has more than one barber taking bookings, and no
  booth link was ever accepted (checked by Lovable).
