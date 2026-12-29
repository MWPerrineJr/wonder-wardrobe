# Plan: deeper detail on the analytics page (analytics 3 of 3)

Branch: `analytics-deeper-detail` · From: intent.md (2026-12-29) · Approved by: Michael on 2026-12-29

## The page

Only "Your numbers" changes. The month and "Fill the week" stay as they are.

```
Your numbers     [7 days | 30 days | 90 days | 12 months | Custom]     [Download]
                 From [2026-12-01]  To [2026-12-31]  [Show]

Sales by service     Sold   Sales    Average   Hours   Per hour
Balayage               12   $2,160      $180      36        $60
Haircut                48   $2,400       $50      36        $67
Products sold           9     $240       $27       —          —
  Shampoo               6     $150       $25
  Pomade                3      $90       $30

Do new clients come back?
First visit     New clients   Back within 60 days
September                14   6 (43%)
October                  11   5 (45%)
November                  9   2 of 4 so far, 5 too early to tell
```

## Choices to check

1. **"Sales per booked hour", not "income":** it's before costs and pay, and uses the time booked in
   the calendar, not the time it really took.
2. **What goes into it:** completed and confirmed appointments that have ended, by the day of the
   appointment. The money is what the ticket charged for services, after discounts and refunds and
   before tax and tips, or the list price when it isn't checked out.
3. **Extras on a ticket** count for the appointment's own service and provider, because only the
   appointment has a time. A ticket without an appointment has no time, so it's left out. So sales
   divided by hours won't always equal the "Sales" column, and the page says so.
4. **Returned means a second visit on a later day within 60 days** of the first. 45 days is when the
   Clients tab calls someone overdue, but clients who come every 6 to 8 weeks would then count as
   lost.
5. **The return table always shows the last 12 months**, whatever dates are chosen. In "the last 30
   days" nobody has had 60 days to come back.
6. **Too early to tell:** the percentage uses only clients whose 60 days are over.
7. **Someone is new at their first visit in the app.** For a shop that just joined, regulars look
   new at first, and the page says so. Deleted accounts are left out: nobody can say who they were.
8. **Custom dates** can be 1 to 366 days long and end today at the latest. The four buttons keep
   counting back from this moment.
9. **No AI briefing for custom dates.** Briefings are saved per range length, so custom dates would
   overwrite the others, and each new choice would be a paid AI call.
10. **Capacity counts the real days in the dates chosen**, instead of an average week. The four
    buttons keep the average week (see the deviations log).
11. **The download is one simple table**: one row for each service, product and provider, with a
    column saying which it is. The dates are in it too. Sales, refunds and tips one by one are
    already in Sales → Download sales.

## Files that change

- `src/lib/analytics-range.ts` (new, with a test): the start, end and comparison for a button or dates
- `src/lib/analytics-hourly.ts` (new, with a test): sales per booked hour
- `src/lib/analytics-return.ts` (new, with a test): who came back, by month of first visit
- `src/lib/analytics-csv.ts` (new, with a test): the file, with the helpers in `csv.ts`
- `src/lib/analytics-sales.ts`, `analytics-capacity.ts` (and tests): products, later voids, real days
- `src/lib/analytics.server.ts`, `analytics.functions.ts`, `analytics-types.ts`
- `src/lib/client-return.functions.ts` (new): the return table, which loads on its own
- `src/components/analytics/charts.tsx`, `range-picker.tsx` (new), `client-return.tsx` (new)
- `src/routes/_authenticated/owner_.analytics.tsx`
- `e2e/full/analytics.spec.ts`, `phone-layout.spec.ts`; `docs/spec.md` R9

## Places that read or change these records (R2)

| Place                                                                               | What it needs                                                               |
| ----------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `analytics.functions.ts` `getShopAnalytics`                                         | Takes a number of days or two dates. Keeps its owner and plan check         |
| `analytics-insights.functions.ts`                                                   | Keeps calling with a number of days. Must not start paying for new rewrites |
| `received-money.server.ts` `loadReceipts`                                           | Nothing: it takes a start and an end already                                |
| `clients.server.ts` `loadClients`                                                   | Nothing: the return table reuses `clientKey` and `isVisit`                  |
| `daily-totals.functions.ts`, `sales-records.server.ts`, `month-totals.functions.ts` | Nothing: they have their own dates                                          |
| Survey invites and feedback in `analytics.server.ts`                                | An end date. Today they only have a start                                   |

## Order of work

### Phase 1: custom dates — done

First, because every other figure uses the dates. The range module, an end for every query, sales
voided later, real days for capacity, then the date fields. No briefing for custom dates.

### Phase 2: sales per booked hour, and products — done

### Phase 3: do new clients come back — done

### Phase 4: download, and finish — done; the preview check is Michael's

The file, phone layout, screenshots in light and dark, the spec, a speed test, all checks, reviews.

## Risks

- **A sale voided after the dates** (from the review of change 1): counted as a sale although it
  never happened. Voids made after the end are loaded too. Tested with the void on either side.
- **A figure that ignores the end date** would mix in later days. One test puts a record of every
  kind just before, inside and just after the dates.
- **Clock changes:** days are 23 or 25 hours then. Dates become moments only through
  `booking-time.ts`. Tested in March and November.
- **Small numbers:** one long appointment can decide a service's figure. The hours are shown beside it.
- **Slower:** the return table reads every visit. It loads apart from the charts. Measured with 5,000
  appointments before release.
  Measured 2026-12-29 on the local test stack, with 5,000 sales and 500 voids: 1.7 seconds for 12
  months, 1.4 for 366 older dates, 0.2 for the return table. The limit from change 1 is 3 seconds.

## Alternatives considered and rejected

- **Sales per open hour for each provider:** needs each provider's own hours, which the app doesn't
  keep yet (back office, piece 5).
- **The return rate for the dates chosen:** misleading for short or recent dates (choice 5).
- **A file with several tables under each other:** spreadsheets can't sort or filter it.
- **Three small releases instead of one:** rejected, because the page, the file
  and the spec change together. Each phase still ends with something that works.
- New dependencies: none.

## Proof

| Success criterion | Proved by                                                                                   |
| ----------------- | ------------------------------------------------------------------------------------------- |
| 1                 | `scripts/check.sh`                                                                          |
| 2                 | `analytics-hourly.test.ts`; one appointment in `analytics.spec.ts`                          |
| 3                 | `analytics-return.test.ts`: day 60, day 61, same day, cancelled, too early, deleted account |
| 4                 | `analytics-range.test.ts`; `analytics.spec.ts` with records just outside both ends          |
| 5                 | `analytics-sales.test.ts` and `analytics.spec.ts`: a sale voided after the dates            |
| 6                 | `analytics.spec.ts`: the file's rows equal the page's                                       |
| 7                 | `analytics.spec.ts`: calls each server function as another owner and without a plan         |
| 8                 | `phone-layout.spec.ts`; by hand in the preview                                              |

## Deviations log

| Date       | What changed from the plan                                                                                                                       | Why                                                                                                                              |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-29 | The four buttons keep an average week for capacity. Only chosen dates count their own weekdays                                                   | Real days would change the figure from day to day, and that figure decides when a briefing is written again: extra paid AI calls |
| 2026-12-29 | More files: `received-money.server.ts` (its end is no longer included), `analytics-buckets.ts`, `analytics-insights.functions.ts`                | Money received at midnight would count on both days                                                                              |
| 2026-12-29 | More files: `e2e/full/helpers.ts` can move a sale to another day, in the test database only                                                      | A saved sale can't be changed, so a void after the dates couldn't be tested                                                      |
| 2026-12-29 | Hours whose sale was on a day outside the dates get a row with nothing sold. After a service is renamed, its older hours show under the new name | They would be missing otherwise. A ticket keeps the old name, and an appointment follows the menu                                |
| 2026-12-29 | "Per hour" is the first column, and "Hours" the last                                                                                             | On a phone the last columns are off the edge until the table is swiped                                                           |
| 2026-12-29 | The hours and money per hour aren't in the AI briefing                                                                                           | It would rewrite every saved briefing, which is paid                                                                             |
| 2026-12-29 | The file is made in the browser from the figures on the page, not by a server function                                                           | It can't differ from the page, and the server already checked the owner and the plan for those figures                           |

## Review decisions

2026-12-29, phase 1 (Claude against `REVIEW.md`, and Codex):

| Finding                                                                              | From                | Decision                                                                                                                                                                                                                                      |
| ------------------------------------------------------------------------------------ | ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Chosen dates load every later void of the shop, not only those of sales in the range | Codex               | Kept. Voids correct mistakes, so there are few, and only three short fields of each are loaded. The page already reads every earlier appointment. Asking by sale would need a second round of requests. The speed test in phase 4 includes it |
| The "Your numbers" heading sits halfway down beside the date fields                  | Claude, screenshots | Fixed                                                                                                                                                                                                                                         |

2026-12-29, phase 2:

| Finding                                                                      | From                | Decision                                                       |
| ---------------------------------------------------------------------------- | ------------------- | -------------------------------------------------------------- |
| The hours of a removed provider were under Unassigned, not beside their name | Codex               | Agreed and fixed, with a test in `analytics-sales.test.ts`     |
| On a phone the columns of both tables ran into each other                    | Claude, screenshots | Fixed: more space between them, and the table scrolls sideways |
| Hours were missing for a service with no sales in the dates                  | Codex, third run    | Agreed and fixed, with a test in `analytics-hourly.test.ts`    |
| On a phone, a long service name pushed "Per hour" off the edge               | Claude              | Fixed: names wrap, with a test in `phone-layout.spec.ts`       |

2026-12-29, phase 3, phase 4 and the whole branch against `origin/main`:

| Finding                                          | From                | Decision                                                                                                                                                                                 |
| ------------------------------------------------ | ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Phases 3 and 4                                   | Codex               | Nothing found                                                                                                                                                                            |
| An end date before the start date can be sent    | Codex, whole branch | Disagreed. The start date can't be later than the end date, so the browser refuses the form. Now tested in `analytics.spec.ts`                                                           |
| Chosen dates stay when switching to another shop | Codex, whole branch | Kept: it lets an owner compare shops over the same dates. Only around midnight, for shops in different time zones, can a date be after the other shop's today, and the page then says so |
