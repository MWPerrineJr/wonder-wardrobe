# Plan: charts an owner can read at a glance

Branch: `analytics-charts` · From: intent.md (2026-12-30) · Approved by: Michael on 2026-12-30

The mockups show what each chart looks like: https://claude.ai/artifact/Q5Rvkdq8sDyaqStY8JXcWT

## Choices to check

1. **A booking left at the payment page no longer counts anywhere on the page.** The app saves it as
   cancelled, with its payment as "failed". Today it's in "Appointments", in cancellations and in the AI
   briefing. The "Appointments" card can go down a little. A saved briefing is written again, once, for a
   shop that has any: one AI call per saved briefing.
2. **How full an hour is** = the time booked in it, divided by the time open in it for each active
   provider. An appointment counts in every hour it covers. Today each counts once, in the hour it starts.
   It uses the same booked and open time as "114 hours booked of 352 open", so the two agree.
3. **Kept** means completed or confirmed. An appointment whose time has passed but is still pending is
   neither kept nor lost: it shows as "Not confirmed", only when there are any.
4. **Lost is at list prices**, for cancelled appointments and no-shows. It doesn't take off a late fee the
   shop kept, or know that the client booked another time. The page says "at list prices".
5. **With too little to go on, the sentence says so.** Below 10 appointments in the dates, "How full each
   hour is" names no emptiest hour. When several hours tie, it names the emptiest day instead, and nothing
   when the days tie too.
6. **"Booked" leaves the money chart.** It stays in its card.
7. **On a phone** (narrower than 640 px) the tables show the name, sales and per hour. The rest shows when
   the phone is sideways, and is always in the download.

## Files that change

- `src/lib/analytics-fullness.ts` (new, with a test): how full each opening hour is
- `src/lib/analytics-sentences.ts` (new, with a test): the sentence above each chart
- `src/lib/analytics-sort.ts` (new, with a test): sorting the rows of a table
- `src/lib/analytics.server.ts`, `analytics-types.ts`: the payment status, what was lost, fullness
- `src/lib/analytics-insights.server.ts`: what lost appointments were worth, the same figure as the page
- `src/components/analytics/charts.tsx`, now 650 lines, is split into `money-chart.tsx`,
  `kept-lost-chart.tsx`, `sales-tables.tsx`, `hours-chart.tsx` and `ratings.tsx`, and removed
- `src/components/analytics/client-return.tsx`: the new and returning sentence, and the top clients
- `src/routes/_authenticated/owner_.analytics.tsx`: the order of the parts
- `src/styles.css`: `color-scheme: dark`, for the calendar icon
- `docs/spec.md`: R9 and the tests list
- `e2e/full/analytics.spec.ts`, `phone-layout.spec.ts`

## Places that read these numbers (R2)

| Place                                                    | What it needs                                                              |
| -------------------------------------------------------- | -------------------------------------------------------------------------- |
| The cards and all charts, from `buildShopAnalytics`      | Bookings left at the payment page are taken out once, before anything else |
| `analytics-insights.server.ts` (AI briefing)             | The same. Keeps its busiest and quietest hours, by appointments            |
| `analytics-csv.ts` (download)                            | Nothing: it holds sales, and those bookings never had any                  |
| `clientMix` and `returningVisits` (new and returning)    | Nothing: they already leave out cancelled appointments                     |
| `clients.server.ts`, `client-return.functions.ts`        | Nothing, for the same reason                                               |
| `fill-week.server.ts` (open hours)                       | Nothing: it counts pending and confirmed only                              |
| Date fields in booking, schedule, expenses, daily totals | The dark calendar icon, from the one line in `styles.css`                  |

## Order of work

Each phase ends with every check passing and both reviews.

### Phase 1: right numbers — built

1. `docs/spec.md` R9: the whole change.
2. Leave out bookings that stopped at the payment page.
3. What the lost appointments were worth, on the page's data and in the briefing.
4. How full each hour is.

### Phase 2: money, and kept and lost — built

1. The sentences for both, then the two charts. "Cancellations & no-shows" goes.

### Phase 3: the tables — built

1. One table for services and one for providers, with a bar in each row, sorting, and the phone columns.
   Products stay together under their line, however the table is sorted.

### Phase 4: hours, ratings and clients — built

1. The hours chart with percentages, and the emptiest one outlined.
2. Ratings without the sentiment list.
3. New and returning clients as a sentence in "Do new clients come back?", with the top clients.
4. The dark calendar icon.
5. Light and dark screenshots at both widths, beside the mockups. All checks and reviews.

## Work packages

Solo: the phases share the page and its data.

| ID  | Owns (files) | Depends on | Size | Skill |
| --- | ------------ | ---------- | ---- | ----- |

## Risks

- **A sentence that sounds surer than the numbers.** Fixed rules, a minimum, and a test for each edge.
- **The hours don't add up to the total.** Tested: open hours times how full they are gives the booked
  time, for appointments inside opening hours. Appointments outside them are in the total but in no hour,
  and the page says so when there are any.
- **Clock changes and half hours.** Hours are cut on the shop's clock. Tested on the day the clock goes
  back, and for a shop that opens at 9:30.
- **New and returning clients come from another request** than the rest of that card. Each shows without
  the other. Tested by failing each.
- **`color-scheme: dark` also changes scroll bars and other browser controls** in dark mode. Checked by
  eye on the booking, checkout and expenses pages.

## Alternatives considered and rejected

- **The earlier period's bars behind this one's:** the weekdays don't line up.
- **AI for the sentences:** costs money on each view, and can be wrong.
- **Keep the chart library for the tables' bars, hours and ratings:** plain elements are simpler there and
  work with a screen reader. The library stays for the two charts by day.
- New dependencies: none.

## Proof

| Success criterion | Proved by                                                                        |
| ----------------- | -------------------------------------------------------------------------------- |
| 1                 | `scripts/check.sh`                                                               |
| 2                 | `analytics.spec.ts`: money on one day, none on the next; totals against the card |
| 3                 | `analytics.spec.ts`: a cancelled, a no-show, and one left at the payment page    |
| 4                 | `analytics-fullness.test.ts`                                                     |
| 5                 | `analytics-sentences.test.ts`                                                    |
| 6                 | `analytics-sort.test.ts`; `analytics.spec.ts` with the keyboard                  |
| 7                 | `phone-layout.spec.ts`, upright and sideways                                     |
| 8                 | `analytics.spec.ts`: "the rest of the page still works", for both requests       |
| 9, 10             | Screenshots, by eye                                                              |

These tests look for wording that changes, so they're updated to the new page and none is dropped: "the
busiest hour is the hour on the shop's clock", "chart labels use the page's text color", "walk-ins, a
second provider and cancellations", "sales by service and provider", and in `phone-layout.spec.ts` the
note under the capacity chart, "Per hour" without swiping, and the page's own check.

## Deviations log

| Date       | What changed from the plan                                                                           | Why                                                                                                                                                                    |
| ---------- | ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-30 | The totals say "These 30 days" and "The 30 days before", not their dates                             | The sentence above uses the same words, and the last 30 days start partway through a day                                                                               |
| 2026-12-30 | The two charts by day aren't animated                                                                | Better for people who prefer less motion, and the bars are there at once                                                                                               |
| 2026-12-30 | The provider table keeps "Avg ticket", which the mockup didn't show. The service table loses "Share" | Nothing else on the page shows a provider's average ticket. The bars show the share                                                                                    |
| 2026-12-30 | This page's menu links wrap when there's no room                                                     | Between 768 and 843 px they pushed the page too wide, and the tables now ask people to turn their phone. The other four owner pages have the same menu: a separate fix |
| 2026-12-30 | The sentence about new clients gives counts ("12 of October's 21"), not a percentage                 | A share of a few clients sounds surer than it is                                                                                                                       |
| 2026-12-30 | Hour colors stop at 60% of the bar color                                                             | The figures on them stay readable in light and dark                                                                                                                    |

## Review decisions

- Phase 1, 2026-12-30: Codex and Claude found nothing to fix.
- Phase 2, 2026-12-30: Codex found nothing. Claude, from the screenshots: date labels touched on a phone, and
  "Kept" and "Not confirmed" looked alike. Both fixed.
- Phase 3, 2026-12-30: Codex found nothing. Claude's new phone test found the menu overflow above. Fixed.
- Phase 4, 2026-12-30: Claude, from the screenshots: "6 of October's 6 new clients" now reads "All 6 of October's new clients".
  Codex: with only one open hour, "none much emptier than the rest" compared nothing. Agreed, and it was also wrong when the emptiest hours tie. The sentence now gives the total and the fullest hour.
- Whole branch, 2026-12-30: Codex: on the Sunday the clocks go back, the hour from 1 to 2 am comes twice but counts as open once, so it can look fuller than it was. True, and left as is: it takes a shop that's open and booked at that hour, one night a year, and opening hours are counted by the clock everywhere else too.
