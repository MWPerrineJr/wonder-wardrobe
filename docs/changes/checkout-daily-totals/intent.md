# Intent: checkout and daily totals (back office 1b)

Branch: `checkout-daily-totals` · Author: Michael (owner) · Date: 2026-12-24 · Status: accepted
Source: `docs/back-office-1-checkout.md`, release 1b (design approved 2026-12-23)

## Problem

Owners can't see what the shop took in. The app records only online prepayments, so cash and
card-reader money, tips, tax and product sales are missing, and "revenue" adds up listed prices.

## Proposed outcome

An owner checks a client out in the app, sees the day's money by payment method and provider,
counts the drawer against it, and can download every sale.

## Current baseline

Paper or a separate app. In The Standing Chair, an appointment is only marked completed.

## Affected users, data and systems

Shop owners. New sale and day-closing records, `bookings`, shop settings, the schedule, the
owner dashboard, the shop page, analytics, shop deletion and the shop deletion reminder email.

## Constraints

- Money is whole cents. The server works out every total and writes every record.
- Only the shop's owner can check out and see totals.
- Days follow the shop's clock. Test and real shops stay apart (R28).
- A finished sale is never edited.
- Sales don't copy the customer's name.
- No new dependencies. No payment is taken by the app in this release.

## Not in this change

- Pay by phone, and Cash App, Venmo or PayPal codes (1c)
- Staff pay (piece 2), stock (piece 4), staff sign-in (piece 5), gift cards (piece 6)
- Changing "total spent" in the client list, which stays based on listed prices

## Success criteria

1. `scripts/check.sh` passes.
2. The design's example comes to $66.99, and unit tests cover tax, discounts, split payments
   and rounding.
3. Checking out twice at once, or retrying, leaves one sale.
4. Another owner, a provider, a customer and a visitor can't read or write a shop's sales.
5. The day's totals equal its sales, refunds and online payments, on the shop's clock, and an
   online deposit is counted once.
6. A finished sale can't be changed. Voids and refunds are new entries, and can't give back
   more than was paid.
7. An owner whose shop is offline can download the sales file.
8. Deleting a shop deletes its sales. Deleting a customer's account keeps the sale without them.
9. By hand in the preview: a simple appointment is checked out in under 30 seconds on a phone.

## Open questions

The choices to approve are under "Choices to check" in `plan.md`.
