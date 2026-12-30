# Plan: a clearer analytics page (analytics 2 of 3)

Branch: `analytics-clear-page` · From: intent.md (2026-12-28) · Approved by: Michael on 2026-12-28

## The page

```
Business Analytics

December so far
Received $4,200   Profit $2,044          See the month →
3 completed appointments were never checked out, so ... isn't counted.

Fill the week
41 of 90 hours are still open in the next 7 days
Today      2h open of 5h left    ██████░░░░
Tue 29     7h open of 18h        ██████░░░░
Wed 30     Closed
...
Overdue clients: no visit in 45 days and nothing booked
Dana R.    62 days ago · 9 visits · $540     [Email] [Text]
Sam T.     50 days ago · 4 visits · $260     [Text]
See all 12 →

Your numbers                    [7 days | 30 days | 90 days | 12 months]
(AI briefing, the six figures and today's charts, unchanged)
```

## Choices to check

1. **The month's line uses the same server function as Sales → By month**, so the two can't differ.
   "Profit" leaves out tips, as there. The missing checkouts are pointed out here too.
2. **Open hours** are opening hours times active providers, less pending and confirmed appointments.
   Time blocked in a provider's Google Calendar isn't taken off, and the page says so.
3. **The next 7 days start today**, and today counts from now.
4. **With no active provider, nothing is open**, because booking offers no times then. The page says
   so and links to the team. This differs from the look back, which counts at least one chair.
5. **Overdue is the Clients tab's rule:** last visit 45 or more days ago and nothing booked.
6. **Five clients are shown, highest spending first**, the order the Clients tab uses. The rest are one
   tap away. Someone without an email or phone number isn't among the five: they can't be contacted.
7. **The date buttons move down** to "Your numbers", because they don't change the parts above.
8. **Links open the right tab** of the dashboard: `/owner?tab=clients`, `sales` or `team`. For someone
   with several shops, the dashboard also opens on the same shop.

## Files that change

- `src/lib/open-hours.ts` (new, with a test): open hours per day
- `src/lib/fill-week.functions.ts`, `fill-week.server.ts` (new): the server function and its loading
- `src/lib/clients.ts`, `clients.functions.ts`: share the loading of clients
- `src/lib/analytics-capacity.ts`: share the opening hours per weekday
- `src/lib/analytics-access.server.ts` (new): the owner and plan check, now in `analytics.functions.ts`
- `src/components/recall-buttons.tsx` (new): moved out of `clients-panel.tsx`, used by both
- `src/components/analytics/month-line.tsx`, `fill-week.tsx` (new)
- `src/routes/_authenticated/owner_.analytics.tsx`, `owner.tsx` (`tab` and `shop` in the address)
- `e2e/full/analytics.spec.ts`, `phone-layout.spec.ts`; `docs/spec.md` R9 and R11

## Places that read or change these records (R2)

| Place                                                      | What it needs                                                |
| ---------------------------------------------------------- | ------------------------------------------------------------ |
| `slots.server.ts`, `booking-hold.ts`                       | Nothing: open hours reuse their rule for what takes up time  |
| `month-totals.functions.ts` `getMonthTotals`               | Nothing: called as it is, with its own owner and shop checks |
| `clients.functions.ts` `listClients`                       | Its loading is shared. Same result                           |
| `analytics.functions.ts`                                   | The access check moves to a shared helper. Same rule         |
| `analytics-insights.functions.ts`, `feedback.functions.ts` | Nothing: each keeps its own check. Not part of this change   |

## Order of work

### Phase 1: open hours and overdue clients on the server — done

The calculation, the server function and its access check, with tests.

### Phase 2: the page — done

The month's line, "Fill the week", the date buttons, and links to the right dashboard tab.

### Phase 3: finish — done; the preview check is Michael's

Phone layout, screenshots in light and dark, all checks, reviews.

## Risks

- **Invited for time that isn't free:** Google Calendar blocks aren't taken off, and an opening can be
  too short for a service. The page says "open hours", and booking still checks every time.
- **The month can't load** for a shop that is offline or of the other kind (R28). The rest of the page
  still shows.
- **More loading:** the clients list reads every visit. It loads apart from the charts, so neither
  waits for the other. Measured with 5,000 appointments before release.
  Measured 2026-12-28 on the local test stack: 0.1 seconds.

## Alternatives considered and rejected

- **Exact bookable times per service:** many calculations per day, and the answer differs per service.
  Hours per day are enough to decide which days to fill.
- **Reading Google Calendar for every provider:** a call to Google per provider at each visit.
- **A new dashboard tab:** there are ten already, and this belongs with the figures.
- New dependencies: none.

## Proof

| Success criterion | Proved by                                                                                            |
| ----------------- | ---------------------------------------------------------------------------------------------------- |
| 1                 | `scripts/check.sh`                                                                                   |
| 2                 | `analytics.spec.ts`: the line equals `getMonthTotals` for a shop with a sale and an expense          |
| 3, 4              | `open-hours.test.ts`, with a fixed clock and a day the clocks change; one day in `analytics.spec.ts` |
| 5                 | `analytics.spec.ts`: an overdue client is listed with links, one with an appointment isn't           |
| 6                 | `analytics.spec.ts`: calls the server function as another owner and without a plan                   |
| 7                 | `analytics.spec.ts`: an error in one part leaves the charts showing                                  |
| 8                 | `phone-layout.spec.ts`; by hand in the preview                                                       |

## Deviations log

| Date       | What changed from the plan                                                                                                                                    | Why                                                    |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| 2026-12-28 | More files: `setup-tour.tsx`. The tour doesn't start by itself for someone who follows a link to a tab                                                        | On a new phone it would have moved them to another tab |
| 2026-12-28 | More files: `clients.server.ts` (the shared loading), `this-week.tsx` (holds the two new parts), `month-totals.tsx` (its note on missing checkouts is shared) | Smaller pieces than one file for everything            |
| 2026-12-28 | Changing the date range reloads only the charts, and an error there no longer replaces the whole page                                                         | Criterion 7                                            |

## Review decisions

2026-12-28, against `origin/main` (Claude against `REVIEW.md`, and Codex):

| Finding                                                                                        | From                | Decision                                                                                                                                                                                                                        |
| ---------------------------------------------------------------------------------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `fill-week.tsx` reads `window`, which fails when the server renders the page                   | Codex               | Disagreed. Every signed-in page has `ssr: false`, and this part only renders once its data has loaded in the browser                                                                                                            |
| The month's line is hidden without an Analytics plan                                           | Codex               | Kept: intent.md makes all of this part of the plan. The spec's sentence was unclear and is rewritten                                                                                                                            |
| "0h open of 0h" just before closing, and dates written "29 Tue"                                | Claude, screenshots | Fixed, with tests in `open-hours.test.ts`                                                                                                                                                                                       |
| If the ten highest-spending overdue clients all had no email or phone, the list would be empty | Codex, last run     | Not fixed. Accounts sign in with an email and walk-ins must give a phone number, so it shouldn't happen. Codex raised deleted accounts on 2026-12-29: `summarizeClients` leaves them out, so they never take a place in the ten |
