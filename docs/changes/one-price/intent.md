# Intent: one price

Branch: `one-price` · Author: Michael (owner) · Date: 2026-12-31 · Status: accepted
Source: stakeholder request

## Problem

Owners choose between Solo, Team and Enterprise, though every plan includes everything and nothing
checks that the plan matches the team. Prices only show to a signed-in owner and inside the demo.
Shops that rent chairs to independent barbers can't tell who pays for whom.

## Proposed outcome

One price: **$120 a month, or $1,000 a year, for each barber who works for the shop.** No plan names.
Booth renters have their own shop and pay for themselves, so nobody is paid for twice. Anyone can
read the price on a Pricing page linked from the home page. The bill follows the team.

## Current baseline

Solo $120/$1,000, Team $200/$2,000, Enterprise $250/$2,500, always billed as one of the chosen plan.
Shops with two or more barbers will pay more than today: 2 go from $200 to $240 a month, 3 from
$250 to $360, 5 from $250 to $600. Michael chose this knowing it (2026-12-31).

## Affected users, data and systems

Shop owners; Stripe subscriptions; the plan, checkout, Billing, Team, demo and home pages; the Terms
and Cancellation Policy; the plan notice email. Clients see no change.

## Constraints

- Nobody is charged more without first seeing the new total and agreeing to it.
- The server counts the barbers. A number sent by the browser is never billed.
- Test payments stay in the preview (R27, R28). No new dependencies.

## Not in this change

- Charging a shop for its booth renters, or renters paying rent in the app.
- Discounts for bigger teams.
- Pay by phone (next change).

## Success criteria

1. `scripts/check.sh` passes.
2. A shop with three barbers taking bookings starts checkout at 3 × $120 or 3 × $1,000; the page, the
   renewal terms and Stripe agree.
3. Barbers who aren't taking bookings and booth renters aren't counted. A shop with nobody taking
   bookings pays for one.
4. Adding a barber, or letting one take bookings again, shows the new total first and changes the
   bill once. Stopping one lowers it.
5. A bill that no longer matches the team is corrected within a day.
6. A shop with lifetime access or no plan is never billed by a team change.
7. `/pricing` opens signed out, on a phone and a computer, in light and dark, and is linked from the
   home page on both.
8. Solo, Team and Enterprise appear nowhere a person can choose them.

## Open questions

- Settled 2026-12-31: an owner who doesn't cut hair isn't counted; only people taking bookings
  count, with a minimum of one.
- Do both existing Stripe prices really charge per unit, in test and live mode? Plan phase 1.
