# Plan: one price

Branch: `one-price` · From: intent.md (2026-12-31) · Approved by: Michael on 2026-12-31

## The rule

Barbers billed = people on the shop's team who are taking bookings, at least 1. Booth renters are on
their own shop's team, so they never count here.

## What people see

`/pricing` (public):

```
Simple pricing
$120 a month per barber          or $1,000 a year per barber
Everything included. 30 days free.

How many barbers work for you?   [-]  3  [+]
$360 a month                     or $3,000 a year

Rent a chair? You run your own shop here and pay for yourself.
Rent chairs out? Your renters pay their own way. Listing them on your page is free.

[Start free trial]   [See the demo]
```

The plan page shows the same price with the shop's own count: "3 barbers taking bookings: $360 a
month". Checkout and Billing show the same total.

On the Team tab, with a plan, before adding a barber or letting one take bookings again:

```
Add Jay to your plan?
Your plan goes from 2 barbers to 3: $360 a month instead of $240, before tax.
You'll pay for the days left in this month on your next bill.
[Cancel]  [Add Jay]
```

During the free trial it says nothing is charged until the trial ends.

## How billing works

- The two existing prices, `analytics_monthly` ($120) and `analytics_yearly` ($1,000), are charged
  once per barber by sending Stripe a quantity. No new prices and no database change.
- A change mid-term is prorated both ways: added days are charged and unused days are credited.
  Crediting removals too means stopping and restarting someone can't charge twice.
- Monthly plans settle this on the next bill. For yearly plans the next bill can be a year away, so
  added
  barbers are charged at once. Phase 1 showed Stripe allows it.
- A daily check inside the `shop-lifecycle` job compares each current plan with its team and corrects
  Stripe. It covers Stripe being down, changes made in Stripe's own pages, and changes that skip our
  server functions.

## Places that read or change the count or the price (R2)

- Change the team: `createProvider`, `updateProvider` and shop creation (`owner.functions.ts`),
  account deletion (`account-deletion.server.ts`), and an owner's direct database access, which the
  daily check covers.
- Start or change a plan: `createCheckoutSession`, `cancelSubscription`, the payments webhook,
  Stripe's customer portal.
- Show a price: `stripe.ts`, `plan-checkout.tsx`, `analytics-upgrade-panel.tsx`,
  `subscription-status-card.tsx`, `your-plan.tsx`, `demo-tour.tsx`, `owner_.subscribe.tsx`,
  `owner_.subscribe_.checkout.tsx`, `plan-change-notice.tsx`, `docs/SETUP-BILLING.md`.

## Order of work

### Phase 1: check Stripe's test mode — done

1. Confirm both prices charge per unit in test and live mode, through Lovable.
2. In test mode, change a managed subscription from 1 to 2 during a trial and after it, monthly and
   yearly, and try charging at once.

Results, 2026-12-31 (run by Lovable): both prices are `per_unit`, `licensed`, $120 a month and $1,000
a year, in test and live mode. A trialing test plan went from 1 to 2: the trial end didn't move and
the next bill became $240 plus tax. The one live plan is on the $120 price; nobody is on Team or
Enterprise. On a plan past its trial, going from 1 to 2 with `always_invoice` charged the difference
at once, and going back credited it on the next bill. A yearly plan itself wasn't tried; the charge
at once was tried on the monthly one.

### Phase 2: the price rule and checkout — done

1. One place for the price, the count and the total. Remove the plan names.
2. The server counts the team and sends the quantity. If the count differs from the one the owner
   agreed to, checkout stops and shows the new total.
3. Checkout says why it stopped, such as a wrong preview address, instead of only "Refresh the page".

### Phase 3: the bill follows the team — done

1. The confirmation box, and a server function that refuses an increase the owner hasn't agreed to.
2. Update Stripe after each team change; update again when Stripe confirms a new plan, in case the
   team changed during checkout.
3. The daily check.

### Phase 4: pricing page and wording — done

1. `/pricing`, a Pricing link in the home page's top bar and, for phones, its footer; the sitemap.
2. The demo, plan notice email, Terms, Cancellation Policy and their date.
3. `docs/spec.md` and `docs/SETUP-BILLING.md`.

### Phase 5: release — to do

1. Reviews, full checks, pull request, then a preview test together with the booth renter invite.
2. Publish.

## Risks

- **Charging the wrong amount.** The server counts, tests read what the fake Stripe received, and
  phase 1 checks the real test mode.
- **Shops already on Team or Enterprise.** There are none in test or live mode (checked 2026-12-31).
  Check again just before release: a price increase needs 30 days' notice under the Terms.
- **Stripe is down when a barber is added.** The barber is saved and the daily check updates the bill.
- **Turning barbers off just before renewal.** Possible, but they'd lose their bookings that day.
  Accepted.

## Alternatives considered and rejected

- New per-barber prices in Stripe: the current two already have the right amounts.
- Counting only at renewal: a yearly shop could add barbers free for months.
- Asking owners to type their number of barbers: it goes out of date.
- New dependencies: none.

## Proof

| Success criterion       | Proved by                                                               |
| ----------------------- | ----------------------------------------------------------------------- |
| 1. All checks           | `scripts/check.sh`                                                      |
| 2. Checkout total       | `e2e/full/billing.spec.ts`: the quantity the fake Stripe received       |
| 3. Who counts           | Unit tests of the rule; `billing.spec.ts` with a paused barber, renter  |
| 4. Team changes         | `e2e/full/team.spec.ts`: total shown, one update, refused without a yes |
| 5. Daily correction     | A test that runs the job on a mismatched plan                           |
| 6. Lifetime and no plan | `team.spec.ts`: Stripe receives nothing                                 |
| 7. Pricing page         | A smoke test and screenshots, phone and computer, light and dark        |
| 8. No plan names        | A search of `src/`; `billing.spec.ts`                                   |

## Deviations log

| Date       | What changed from the plan                                     | Why                                                                                       |
| ---------- | -------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| 2026-12-31 | The old plans are removed completely, not kept for display     | Nobody is on one, in test or live mode                                                    |
| 2026-12-31 | The demo's price and the setup notes changed in phase 2, not 4 | They used the plan list that phase 2 removed                                              |
| 2026-12-31 | The Cancellation Policy no longer refuses every credit         | It ruled out crediting a barber's unused days, which this change does                     |
| 2026-12-31 | The home page and sitemap tests are in the full set, not smoke | Those pages need a database                                                               |
| 2026-12-31 | The team form waits for the team list                          | A test showed that adding someone sooner skipped the new total (the server still refused) |

## Review decisions

- Codex, 2026-12-31: plans on the old Team and Enterprise prices aren't matched to the team. Not
  followed: nobody is on one, in test or live mode (checked the same day), and they can no longer be
  bought. The check is repeated just before release.
- Codex, 2026-12-31 (before the pull request): a yearly plan on its free trial used the setting that
  charges at once. Followed: it now waits for the trial to end, with a test.
