# Intent: an auto-renew switch, and agreeing to the terms before paying

Branch: `auto-renew-and-terms` · Author: Michael (owner) · Date: 2026-12-26 · Status: accepted
Source: Michael, while testing the new Billing page

## Problem

- Michael couldn't find where to turn auto-renew off. It's a button on Billing, shown only once a
  plan has started, and the Payments tab has nothing.
- After it's clicked, the page can still say "Auto-renew on". The app's own save is refused by the
  database and the error is ignored, so the page waits for Stripe's message.
- Before paying, the page only says "By subscribing, you agree". The owner never confirms it, and
  nothing records which terms they saw.

## Proposed outcome

An owner sees at a glance whether auto-renew is on and switches it where they look for it. Nobody
can pay for a plan without ticking a box to agree to the terms, and there's a record of it.

## Affected users, data and systems

Shop owners. Billing, the Payments tab, checkout, the Cancellation Policy's directions. Stripe
checkouts and subscriptions carry the policy version. No database change.

## Constraints

- The server refuses a checkout without the agreement; the box alone isn't the guard.
- The box starts unticked, and the renewal terms stay next to it.
- Turning auto-renew off still asks for confirmation.
- Prices, trial length and who may change a plan stay the same.

## Not in this change

- A switch on the checkout page. With auto-renew off during the trial, the plan would end with it:
  the owner is never charged and the shop goes offline.
- Asking owners who already have a plan to agree again
- Clients' booking payments

## Success criteria

1. `scripts/check.sh` passes.
2. With a plan, Billing and the Payments tab both show a switch that turns auto-renew off and on.
   Without a plan there is no switch. With lifetime access there is none either, unless an old
   subscription is still running: then Billing has it, so the owner can stop paying.
3. The switch stays right after a refresh, even if Stripe's message never arrives.
4. Turning it off asks first; keeping it on changes nothing.
5. The card form appears, and Stripe is asked for a checkout, only after the box is ticked.
6. The server refuses a checkout with no agreement, or agreement to an older version.
7. The checkout and the subscription in Stripe carry the policy version agreed to.
8. Another owner can't change auto-renew for a shop that isn't theirs.
9. The pages fit a phone in light and dark, with screenshots saved in this folder.

## Open questions

None.
