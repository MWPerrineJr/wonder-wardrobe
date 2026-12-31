# Plan: a demo shop with three years of sample data

Branch: `demo-shop` · From: intent.md (2026-12-30) · Approved by: Michael on 2026-12-30

## Approach

The real screens ask for their data in one place, `useShopData()`. For an owner it asks the server, as now. In
the demo it calculates the same answers in the browser from made-up records, with the same code the server uses.
So the demo shows the real app, stays up to date with it, and can't reach anyone's data.

## The sample shop

- "The Sample Chair", a name that says it isn't a real shop, on Central Time, closed on Sunday and Monday.
- Year 1: the owner alone. Year 2: a second and third provider. Year 3: a fourth, products and deposits.
- Prices rise a little each year. Decembers are busy, January and Tuesday afternoons are quiet, and some
  clients stop coming, so there is someone to win back.
- About 1 in 12 appointments is lost. Ratings are mostly 4 and 5 stars, with a few poor ones.
- Rent, supplies and other expenses each month, so there is a real profit to show.
- One seed and the date of today decide everything, so it's the same for everyone and never gets old.

## Files that change

- `src/lib/analytics-build.ts` (new): the calculating part of `analytics.server.ts`, moved without changes
- `src/lib/fill-week-build.ts` (new): the same for the open hours and overdue clients
- `src/lib/demo-*.ts` (new): the sample shop's records, and the answers calculated from them, with tests
- `src/hooks/use-shop-data.tsx` (new): where the screens ask for data
- `src/components/analytics/*`, `clients-panel`, `daily-totals`, `month-totals`, `expenses`: use it
- `src/components/demo/` (new): the sample label, the menu, the tour
- `src/routes/demo.index.tsx`: the demo itself. `/demo/embed` keeps the six steps, without the link to a live shop
- `docs/spec.md`: a new rule, R35, and its tests

## Order of work

### Phase 1: analytics and the tour — done

1. Move the calculations out of the server files. Existing tests must pass unchanged.
2. The sample shop's records, tests first.
3. The analytics screen in the demo, with a written sample briefing, labelled as a sample.
4. The label, the menu, the trial button and the tour of six stops: money received, lost appointments, best
   service per hour, the emptiest hour, clients to win back, ratings.

It can go live after this phase.

### Phase 2: the shop's daily work — done

1. Sales by day and by month, three years back. Expenses and profit.
2. Clients, with their history. Every button that would save or send says it's a demo.
3. Two more tour stops: this month's profit, and a client's history.

### Phase 3: what a client sees — done

1. The shop's own page and booking, up to "You're booked", with nothing saved.
2. The survey a client gets the day after.

Each phase: all checks, both reviews, screenshots, then its own pull request with Michael's yes.

## Work packages

Solo: every phase builds on the same data and screens.

| ID  | Owns (files) | Depends on | Size | Skill |
| --- | ------------ | ---------- | ---- | ----- |

## Risks

- **Moving the analytics code changes a real owner's numbers.** It moves without edits, in its own commit,
  and the existing tests aren't touched.
- **The demo is slow on a phone.** Three years is roughly 20,000 appointments. Measured at the end of phase 1
  step 2, before the screens are built. If it's over the limit, daily totals are prepared per month, on demand.
- **Someone takes the sample for a real shop or real results.** The label is on every screen, and the shop is
  never in the marketplace, the shop list or the sitemap's shops.
- **A button in the demo does something real.** The demo's data source has no way to save. A test clicks each
  one and fails on any request.

## Alternatives considered and rejected

- **A real shop account filled with fake records:** it would show in the marketplace or need exceptions
  everywhere, take bookings, mix with real figures, get old, and need a login to look at.
- **Pictures or a video:** quick, but wrong after the next change, and nobody can click around.
- **Separate demo screens that look like the app:** two versions of every screen to keep up.

## Proof

| Success criterion             | Proved by                                                                                                  |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------- |
| 1. Checks, same analytics     | `scripts/check.sh`, with `e2e/full/analytics.spec.ts` unchanged                                            |
| 2, 3. The data and its story  | `src/lib/demo-*.test.ts`                                                                                   |
| 4, 5. Nothing real is reached | `e2e/full/demo.spec.ts`: signed out, every screen and button, any request to those services fails the test |
| 6. The tour and addresses     | `e2e/full/demo.spec.ts`                                                                                    |
| 7. Speed and phone            | A timed test with a slowed-down processor, `e2e/full/phone-layout.spec.ts`, and Michael's phone            |
| 8. Looks                      | Screenshots                                                                                                |

## Deviations log

| Date       | What changed from the plan                                                            | Why                                                                                     |
| ---------- | ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| 2026-12-30 | The demo's code is in `src/lib/demo-*.ts`, not a folder                               | The unit tests only run from `src/lib/` itself                                          |
| 2026-12-30 | `booking-time.ts` reuses its time-zone formatters                                     | A year of analytics took 6.7 seconds without, and 0.5 with. Owners' pages gain too      |
| 2026-12-30 | The Stripe loader moved to `stripe-loader.ts`                                         | Reading the plan prices loaded Stripe's script on `/demo`, against criterion 4          |
| 2026-12-30 | A client contacted in the demo moves to "Contacted", until the page is closed         | It shows how the feature works. Nothing is sent or saved                                |
| 2026-12-30 | Phase 1's menu goes to the parts of the page, by `#part`                              | There's only one screen until phase 2                                                   |
| 2026-12-30 | The analytics page's content moved to `analytics-screen.tsx`                          | The demo and the owner's page show the same component                                   |
| 2026-12-30 | The tour plays by itself: 18 floating notes in six parts, about 90 seconds            | Michael asked for it after the first screenshots, and approved the design               |
| 2026-12-30 | The money part has five notes and the last part four, not two or three                | They also cover the month, the AI briefing, the totals and the open week                |
| 2026-12-30 | The figures count up by changing the page's text, not in the owner's screens          | Owners' screens only got ids and unseen markers (`data-figure`, `data-bar`)             |
| 2026-12-30 | Phase 2 is on its own branch, `demo-daily-work`, with its plan in this folder         | It continues this change, and phase 1's pull request was still open                     |
| 2026-12-30 | Three tour parts with 11 notes, not two stops: sales, profit and clients              | Each new screen explains itself, as the first ones do. The tour is longer for it        |
| 2026-12-30 | Checkout works in the demo up to "Finish sale"                                        | It opens from Sales, and an empty window would show less than the app does              |
| 2026-12-30 | In the demo only, the client list scrolls in its own box                              | 859 clients made the page 54,000 pixels tall. The owner's screen isn't changed          |
| 2026-12-30 | Every download in the demo is named `sample-…`, by the download button itself         | There are three files now, and a new one can't forget it                                |
| 2026-12-30 | Phase 3 is on its own branch, `demo-client-view`, on top of phase 2                   | Phase 2's pull request was still open                                                   |
| 2026-12-30 | The shop's header and the survey form moved to `shop-front.tsx` and `survey-form.tsx` | The demo and the real pages show the same components                                    |
| 2026-12-30 | The sample shop's deposits are 25% of the price, not $10                              | The app only has deposits as a share, and the booking page shows it                     |
| 2026-12-30 | "Booking confirmed" scrolls into view, for real clients too                           | It replaces a much longer form, and was above the screen                                |
| 2026-12-30 | The map, and the links to the client's account and calendar, aren't in the demo       | They ask the server, or open something real                                             |
| 2026-12-30 | `booking-time.ts` remembers the shop's clock per minute, up to 100,000 times          | The demo's speed test took 3.1 and 3.7 s on GitHub, over its 3 s limit; the limit stays |

## Review decisions

- 2026-12-30, Codex: the demo's download didn't say its numbers are made up (R35). Agreed and fixed: the
  file is named `sample-…` and a message says so.
- 2026-12-30, Claude: with chosen dates the AI briefing isn't on the page, and the tour waited for it. Fixed:
  it goes on after 5 seconds, and "Take the tour" starts from the first dates.
