# Intent: notice when Stripe restricts a shop

Branch: `payout-status-updates` · Author: Michael (owner) · Date: 2026-12-24 · Status: draft
Source: follow-up in `docs/changes/connect-accounts-v2/plan.md`

## Problem

Stripe can stop a shop from taking payments after it's connected, for example when it needs
more identity details. The app reads the shop's status only when the owner comes back from
Stripe's sign-up pages or clicks Refresh status. Until then it keeps offering online payment:
a client may see an error instead of a booking, and the owner isn't told.

## Proposed outcome

When Stripe restricts a shop, the app stops asking its clients to prepay, and they can still
book. The Payments tab tells the owner to finish what Stripe needs. When Stripe lifts the
restriction, prepayment comes back by itself.

## Affected users, data and systems

Shop owners, their clients, `shop_payout_accounts`, the payments webhook, the Payments tab,
and Stripe's webhook settings in the sandbox and live accounts.

## Constraints

- Plan webhooks keep working exactly as now; their secrets don't change.
- Without the new settings, the app behaves as it does today.
- No new dependencies and no database change.

## Not in this change

Emailing owners about a restriction, and collecting money a shop owes.

## Success criteria

1. `scripts/check.sh` passes.
2. A Stripe message signed with the new secret updates only that shop's status, in its own mode.
3. A message signed with neither secret is refused, as now.
4. A restricted shop's clients can book without prepaying; prepayment returns when it's lifted.
5. The Payments tab says when Stripe needs something from the owner.
6. In the preview: a real sandbox message updates a shop without clicking Refresh status.

## Open questions

- What does Stripe report for a shop made with Accounts v2? The refund test on 2026-12-25
  shows it. If `charges_enabled` can be true while transfers are off, the app must check both.
- Does Stripe refuse a card payment to a shop whose transfers are off when the payment page is
  created, or later? Its documentation doesn't say. Check in the sandbox.
