# Intent: a billing page owners can find

Branch: `billing-page` · Author: Michael (owner) · Date: 2026-12-26 · Status: accepted
Source: Michael, while checking his own shop's plan on the live site

## Problem

An owner can't easily find or finish paying for their plan.

- The page is called "Plans", but the Terms and Cancellation Policy tell owners to go to "Billing".
- On a phone, an owner whose shop is live has no menu link to it.
- The card form opens below all three plans, so the owner has to scroll to find it.
- After paying, the owner lands on Feedback and nothing confirms the payment. If Stripe's message
  is late, the plan picker shows again and they could pay twice.

## Proposed outcome

An owner finds Billing from any dashboard page, on any device. They pay on a page that shows only
what they chose, then see that their plan is on.

## Current baseline

Menu link "Plans" on two of the five owner pages, on wide screens only. One long page for plans,
terms and the card form.

## Affected users, data and systems

Shop owners. The billing, Payments, Analytics and Feedback pages, the account menu, and the
addresses Stripe returns to. No stored data changes.

## Constraints

- `/owner/subscribe` keeps working: emails already sent link to it.
- The renewal terms stay next to the card form, before payment.
- Prices, trial length and who may pay don't change. The server still checks all of them.
- Auto-renew is turned off and on in one place only.
- No database change and no new dependencies.

## Not in this change

- Changing plans inside the app: Stripe's portal does that
- A shared header for the five owner pages
- The webhook signing secret and Stripe settings, which are checked by hand
- Expenses and profit, which comes next

## Success criteria

1. `scripts/check.sh` passes.
2. From each of the five owner pages, an owner reaches Billing on a computer and on a phone.
3. Choosing a plan opens a page with that plan's price, the renewal terms and the card form, and
   no other plans. Going back returns to the plans.
4. With several shops, the shop that was picked is the one that is paid for.
5. After payment, the owner sees their plan without refreshing. Until Stripe confirms it, they see
   a waiting message and no way to pay again.
6. The Payments tab shows the shop's own plan and links to Billing, for a trial, a paid plan,
   auto-renew off, a failed payment, lifetime access, the free window and no plan.
7. An owner who leaves before paying starts again, and their old checkout stops working. One who
   paid and left can't pay again, even if Stripe's message never arrives.
8. Another owner can't open checkout for a shop that isn't theirs.
9. The pages fit a phone in light and dark, with screenshots saved in this folder.
10. By hand in the preview: a new shop starts a trial with the test card and sees its plan.

## Open questions

None. The choices to approve are at the top of `plan.md`.
