# Intent: the processing fee, and telling owners

Branch: `processing-fee` · Author: Michael (owner) · Date: 2026-12-23 · Status: accepted
Source: `docs/back-office-1-checkout.md`, release 1a

## Problem

When a client prepays, the shop is sent the full amount and Stripe takes its processing
fee from The Standing Chair's balance. Every deposit costs the platform money, and
owners aren't told that taking payments has a cost.

## Proposed outcome

The fee (2.9% + 30¢) comes out of the shop's payout. An owner sees it, in plain words, and
accepts it before the app takes any online payment for the shop. An owner who doesn't
want it uses their own payment methods.

## Affected users, data and systems

Shop owners, the booking checkout, refunds of late payments, the Terms, `/owners`,
the owner's payments screen, `bookings`, one new table.

## Constraints

- Clients pay the listed price; nothing is added to their bill.
- Call it a "processing fee", never a "surcharge".
- The server enforces acceptance; the browser only shows it.
- No new dependencies.

## Not in this change

Checkout, daily totals, cash discount, pay by phone, collecting disputes from shops.

## Success criteria

1. `scripts/check.sh` passes.
2. A deposit or prepayment carries an application fee of 2.9% + 30¢, rounded up.
3. Without an acceptance of at least the current rate, the shop takes no online payment
   and can't start connecting payouts, tried against the server itself.
4. Only the server writes acceptances; an owner reads only their own shop's.
5. A payment the app refunds because it came too late gives the shop its fee back. Any
   other refund doesn't.
6. The payments screen, `/owners`, the Terms and the email state the same rate, from one
   constant.

## Open questions

- Does the platform's own Stripe pricing match 2.9% + 30¢? Michael checks before release.
