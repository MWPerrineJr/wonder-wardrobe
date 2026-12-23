# Intent: 30-day free trial

Branch: `trial-30-days` · Author: Michael Perrine (owner) · Date: 2026-12-23 · Status: accepted
Source: stakeholder request

## Problem

New shops get a 90-day free trial. The owner wants 30 days, in place before the
next publish.

## Proposed outcome

Every shop gets 30 days from the day it's created, and every page, policy and
checkout says so.

## Current baseline

`TRIAL_DAYS = 90` drives checkout and the policies; the owners page, demo tour,
plan pages and billing card repeat "90 days" by hand.

## Affected users, data and systems

- Owners who created a shop but haven't started a plan: 30 days from creation
  instead of 90. There are no paying shops today.
- Trials already started keep the end date Stripe holds.

## Constraints

- No database change and no new dependencies.

## Not in this change

- Light and dark mode (its own change).
- `owner_signups.signup_trial_ends_at` on existing rows: admin tracking only,
  it keeps the old date and doesn't affect billing.
- The one-time 30-day free window for shops that predate paid-only.

## Success criteria

1. `scripts/check.sh` passes.
2. Checkout sends Stripe a trial ending 30 days after the shop was created.
3. The plan page says 30 days, and no page or policy still promises 90.
4. The billing card shows the trial's own end date without naming a length, so
   an older 90-day trial isn't described wrongly.

## Decisions

- 30 days for every shop, not only new ones: there are no paying shops, and one
  rule is easier to understand (owner, 2026-12-23).
- No notice to account holders under Terms section 17: the owner's shops are the
  only ones on the app (owner, 2026-12-23), so nobody loses promised days.
