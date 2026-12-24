# Intent: connect payouts with Stripe's Accounts v2

Branch: `connect-accounts-v2` · Author: Michael (owner) · Date: 2026-12-24 · Status: accepted
Source: the preview test of the processing fee release

## Problem

No shop can connect payouts. Stripe refuses the app's request for a `type: "express"`
account from a new platform and says to use Accounts v2. Without payouts there are no
online payments, and the refund test that holds up the processing fee release can't run.

## Proposed outcome

"Connect payouts" opens Stripe's sign-up form again. Owners see no other difference.

## Constraints

- The platform still covers Stripe's fees and losses, and shops get the Express Dashboard.
- No new dependencies and no database change.

## Not in this change

Moving the sign-up link, status refresh, dashboard link or webhook to v2.

## Success criteria

1. `scripts/check.sh` passes.
2. The app creates the account through Accounts v2 with the agreed settings.
3. An owner without an email gets a clear message.
4. Connecting again reuses the shop's account.
5. In the preview: Stripe's form opens, the shop becomes "Ready to accept payments", and a
   $50 payment is refunded in full when the shop cancels.
