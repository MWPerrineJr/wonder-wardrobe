# Plan: one barber per shop

Branch: `one-barber-per-shop` · From: intent.md (2026-12-31) · Approved by: Michael on 2026-12-31

## The rule

A shop has at most one provider taking bookings. The database refuses a second, with a unique index
on `providers (shop_id)` where `is_active`. An owner can write to `providers` directly, so a check
only in the server functions wouldn't be enough.

## What people see

- **Dashboard:** the Team tab becomes "Your profile": the barber's name, Rename, and Stop or Take
  bookings. No "Add someone" and no booth renters. If creating the shop didn't save its barber, the
  tab asks for the name.
- **Pricing, Billing, checkout:** "$120 / month" or "$1,000 / year", without "per barber" or a count.
- **Booking and walk-in:** no "Select provider" step; the remaining steps are renumbered.
- **Shop page:** no "Independent professionals here".
- **Demo:** one barber instead of four, so its sales, bookings and clients are smaller.

## Places that read or change the rule (R2)

- Add or change a provider: `createOwnerShop`, `createProvider`, `updateProvider`
  (`owner.functions.ts`), and an owner's direct database access. Account deletion is unchanged
  except for its bill update.
- Count barbers for the bill: `shop-barbers.server.ts`, `plan-barbers.server.ts`,
  `team-change.server.ts`, `billing.functions.ts`, `payments-webhook.server.ts`,
  `account-deletion.server.ts`, the `shop-lifecycle` job.
- Show the count or price: `plan-checkout`, `your-plan`, `subscription-status-card`,
  `analytics-upgrade-panel`, `plan-increase-dialog`, `demo-tour`, `pricing.tsx`,
  `owner_.subscribe.tsx`, `owner_.subscribe_.checkout.tsx`, `legal.ts`.
- Choose a provider: `booking-panel`, `shop.$slug_.walk-in`. Free times (`slots.server.ts`) and
  open hours (`fill-week.server.ts`) already work for one.
- Booth renters: `booth-links*.ts`, `booth-renters-list`, `booth-renters-panel`, `add-someone`,
  `booth-invite.$token`, `shops.functions.ts`, `shop.$slug`, `onboarding.owner` (`invite`), `owner.tsx`.
- Old providers stay in sales, analytics, client history and both files. The table by provider shows
  only when a period has more than one.

## Order of work

### Phase 1: check the live data — in progress

Result, 2026-12-31 (run by Lovable on the live database): 0 shops with more than one provider taking
bookings, and 0 accepted booth links. Still to do: step 2, in Stripe.

1. Lovable counts, without names, the shops with more than one provider taking bookings, how many
   providers they have, future appointments with the extra ones, and accepted booth links.
2. Michael checks in Stripe that no live subscription has a quantity above 1.
3. If any shop is affected, stop: Michael decides with that shop before the database rule is applied.

### Phase 2: the rule, billing and booking — built (pull request 1)

1. Migration with the index and its database test; `createProvider` only for a shop with none.
2. Bill one plan. Remove the count, the "your plan goes up" question, and matching the bill to the team.
3. The profile tab, booking and walk-in.

### Phase 3: remove booth renters — built (pull request 1)

1. The invite page, panel, list, server functions and the onboarding `invite` step.
2. Leave the `booth_links` table in place, unused. Dropping it is a separate, later step.

### Phase 4: demo and wording — built (pull request 2)

1. The demo's story with one barber, and its screens.
2. Terms section 5, Cancellation Policy section 3, the renewal sentence, the policies' date, the home
   and owners pages, and the dashboard tour.

### Phase 5: release — to do

1. Count shops with several active barbers again (phase 1's query); it must still be 0.
2. Preview test, then apply the migration and publish on the same day: the published site still
   offers "add a provider", which the database would then refuse with a plain error.

`docs/spec.md` changes in each phase: R4, R6, R7, R12, R35 and R36.

## Tests that go or change

Whole features go, so their tests go too: `booth-renters.spec.ts`, `booth-links.test.ts`,
`team-billing.spec.ts`, and the parts of `team.spec.ts`, `billing.spec.ts`, `pricing.test.ts` and
`legal.test.ts` about several barbers. `99_booth_links.sql` stays while the table does. Tests that
only use a second provider as sample data are changed, and each is listed in the deviations log.

## Risks

- **A live shop has several barbers.** Phase 1 finds it before anything is built on the rule, and
  the index can't be created while one exists.
- **A subscription with a quantity above 1** would keep charging for more. Phase 1 checks; the
  published site has never sold one.
- **Shops with employees can't use the app.** Accepted by Michael, 2026-12-31.
- **The social videos** show the four-barber demo. Michael decides whether to record them again.

## Alternatives considered and rejected

- Hiding the buttons only: an owner could still add a second barber another way, and the unused
  billing code would stay.
- Keeping booth renters: the shared list brings clients, but it connects separate businesses.
- Deleting extra providers: it would take their names off past sales.

## Proof

| Success criterion    | Proved by                                                                      |
| -------------------- | ------------------------------------------------------------------------------ |
| 1. All checks        | `scripts/check.sh`                                                             |
| 2. One barber        | Database test: insert, switch on, two at once; `team.spec.ts`, server function |
| 3. One plan          | `billing.spec.ts`: the quantity the fake Stripe received; `pricing.test.ts`    |
| 4. Booking           | Browser tests of booking and walk-in: the saved provider                       |
| 5. Nothing left over | A search of the built pages' wording; the old invite address                   |
| 6. Past records      | Analytics and sales file tests with a provider who no longer takes bookings    |
| 7. The demo          | `demo-daily-work.test.ts`, `demo.spec.ts`, screenshots                         |

## Review decisions

- Codex, 2026-12-31: switch off extra active providers in the migration, or creating the index can fail.
  Not followed: the live database has no such shop, and failing is safer than choosing for an owner which
  barber stops taking bookings. Phase 5 repeats the count just before the migration is applied.
- Codex, 2026-12-31 (pull request #59): with an older inactive barber on record, stopping bookings made the
  profile show that person instead. Fixed: with nobody taking bookings, it lists everyone by name.

## Deviations log

| Date       | What changed from the plan                                                                                                                                                                                                                    | Why                                                                                                                                        |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| 2026-12-31 | Phases 2 and 3 are one pull request                                                                                                                                                                                                           | The Team tab, "Add someone" and the plan page mix both features; splitting them needed throwaway code                                      |
| 2026-12-31 | The Terms, Cancellation Policy, renewal sentence and "per barber" prices changed here, not in phase 4                                                                                                                                         | They describe the billing that this part removes                                                                                           |
| 2026-12-31 | The booking page names the barber, and says when they aren't taking bookings                                                                                                                                                                  | With nothing to choose, clients still need to know who they'll see                                                                         |
| 2026-12-31 | The server picks the barber, and the browser no longer sends one                                                                                                                                                                              | One place decides, so an appointment can't be saved for a former barber                                                                    |
| 2026-12-31 | Tests with a second provider as sample data now have one who doesn't take bookings: `analytics`, `month-totals`, `accountant-file`, `checkout`, `70_booking_writes`, `90_provider_login_links`; `60_account_deletion` pauses the first barber | The database refuses two                                                                                                                   |
| 2026-12-31 | `test-shops` no longer lists `createProvider`                                                                                                                                                                                                 | It doesn't change a bill any more, so it isn't a payment action                                                                            |
| 2026-12-31 | The table by provider still shows for one barber                                                                                                                                                                                              | Moved to phase 4, with the demo                                                                                                            |
| 2026-12-31 | Expectations changed in `analytics` (270 open hours, not 540), `demo` (no barber to choose) and `phone-layout` (the tab's name)                                                                                                               | The first full run showed they described two barbers, the removed step and the old tab                                                     |
| 2026-12-31 | The plan-change email said "for each barber taking bookings"; fixed in phase 4                                                                                                                                                                | Missed in pull request #59, whose search didn't cover the emails                                                                           |
| 2026-12-31 | The demo has no wages, its bills fit one chair, and the tour's two notes about the provider tables are gone                                                                                                                                   | The owner is the only barber, and those tables don't show for one                                                                          |
| 2026-12-31 | Demo tests changed: figures for one barber, no provider choice, one barber's free times                                                                                                                                                       | They described four barbers                                                                                                                |
| 2026-12-31 | The demo's links tell the router not to scroll (`resetScroll={false}`)                                                                                                                                                                        | With one barber the demo loads faster, and a test met an older fault: for a link followed again, the router put the page back where it was |
| 2026-12-31 | A link to a part of the demo aims again while the page is still growing                                                                                                                                                                       | The faster demo starts scrolling before the parts above have loaded, and stopped too early                                                 |
| 2026-12-31 | `phone-layout` adds a former barber's visit to its sample data; its checks are the same                                                                                                                                                       | The table by provider only shows with more than one                                                                                        |
