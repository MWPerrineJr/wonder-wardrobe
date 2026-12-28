# Plan: correct numbers on the analytics page (analytics 1 of 3)

Branch: `analytics-correct-numbers` · From: intent.md (2026-12-28) · Approved by: Michael on 2026-12-28

## Approach

`analytics.server.ts` loads and calculates everything in one 350-line function, which can only be
tested through a database. Each calculation that changes moves into its own small module with unit
tests, and the function keeps the loading. One shared helper loads long lists a page at a time.

## Choices to check

1. **Who counts as one client:** the same rule as the Clients tab. Someone with an account is their
   account, and a walk-in is their phone number. A walk-in who later makes an account is two clients.
2. **What counts as a visit:** also the Clients tab's rule: anything but a cancellation or no-show.
3. **Average ticket** counts completed and confirmed appointments only, everywhere on the page. The
   "Bookings" and "Appts" columns count the same ones, so sales divided by count gives the average.
4. **Sales by service and provider:** a checked-out appointment counts what the ticket charged, after
   discounts and before tax and tips, on the day of the sale. One that isn't checked out counts its
   list price, as now. The labels say so.
5. **Products** sold at checkout get one "Products" line under Sales by service, and count for the
   provider who sold them. A list of each product waits for change 3.
6. **Capacity** is open hours times the number of active providers today. The app doesn't keep when
   someone was active, so after hiring or leaving, older periods are approximate. The page says so.
7. **"Booked revenue" stays the list price** of what's on the calendar, and "Received" stays the
   money that came in. Neither had an error apart from the missing rows.
8. **AI briefing:** the names become numbers, such as "3 clients came more than once". Saved briefings
   were written from wrong figures and can hold names, so each is replaced the next time it's opened.
   That's one AI call per shop and range. Provider names are still sent: the briefing is about them.
9. **The Clients tab** is fixed too. It has the same 1,000-row limit, and loses its oldest visits,
   which are the overdue clients. It's one small edit with the shared helper.

## Files that change

- `src/lib/all-pages.ts` (new, with a test): loads a list a page at a time. Taken from
  `received-money.server.ts`, which then uses it
- `src/lib/analytics-clients.ts`, `analytics-sales.ts`, `analytics-capacity.ts` (new, each with a test)
- `src/lib/clients.ts`: shares its "who is one client" rule; `clients.functions.ts`: loads every visit
- `src/lib/analytics.server.ts`: loads everything, uses the new modules
- `src/lib/analytics-insights.server.ts`: no client names, and a new version mark so old briefings
  are rewritten
- `src/components/analytics/charts.tsx`: labels only
- `e2e/full/analytics.spec.ts`
- `docs/spec.md` R9: what each figure counts

## Places that read or change these records (R2)

| Place                                           | What it needs                                                 |
| ----------------------------------------------- | ------------------------------------------------------------- |
| `analytics.functions.ts` `getShopAnalytics`     | Nothing: it passes on what `buildShopAnalytics` returns       |
| `analytics-insights.functions.ts`               | Nothing: it compares the version mark already                 |
| `clients.functions.ts` `listClients`            | Load every visit                                              |
| `walk-in.functions.ts`                          | Nothing: the phone number is already required and saved       |
| `month-totals.functions.ts`, `checked-out.ts`   | Nothing: analytics reuses their "checked out" rule            |
| `day-totals.ts` `providerTotals`                | Nothing: analytics must agree with it, which a test checks    |
| `sales-records.server.ts`, `expenses.server.ts` | Nothing: they already load a page at a time. Left as they are |

## Order of work

### Phase 1: every row counts — done

The shared helper, then analytics (appointments, earlier clients, invites, feedback) and the Clients
tab. First, because every other figure depends on it.

### Phase 2: clients, capacity and averages — done

Who is one client, what's a visit, capacity per provider with half hours, average ticket.

### Phase 3: sales as charged — done

Service and provider sales from the tickets, with voids, refunds and products.

### Phase 4: the briefing and the rest — done

No client names, old briefings replaced, labels, spec, all checks, reviews.

## Risks

- **Counting twice:** an appointment and its ticket. An appointment with a sale that isn't voided
  never counts its list price, also when the sale falls outside the range. Tested both ways.
- **Slower for a busy shop:** the 12-month view loads 24 months, a page at a time. Measured with
  5,000 appointments before release; if it takes over 3 seconds, the adding up moves to the database.
  Measured 2026-12-28 on the local test stack: 0.3 seconds.
- **Figures will change** for shops that already look at the page. All are Michael's own for now.

## Alternatives considered and rejected

- **Add up in the database** (SQL functions): fastest for very large shops, but it needs a migration
  and a second copy of the rules for clients and checkouts. Kept as the way out if the speed test fails.
- **Raise the 1,000-row limit:** only moves the problem, and is a hosting setting outside this code.
- **Fix it inside the new page (change 2):** the figures would stay wrong longer, and a mistake
  would be hard to tell apart from a design change.
- New dependencies: none.

## Proof

| Success criterion | Proved by                                                                                    |
| ----------------- | -------------------------------------------------------------------------------------------- |
| 1                 | `scripts/check.sh`                                                                           |
| 2                 | `all-pages.test.ts`; `analytics.spec.ts` with more than 1,000 rows, for the page and Clients |
| 3, 5              | `analytics-clients.test.ts`, `analytics-sales.test.ts`; walk-ins in `analytics.spec.ts`      |
| 4                 | `analytics-capacity.test.ts`                                                                 |
| 6                 | `analytics-sales.test.ts`, including that provider sales equal the daily totals (R32)        |
| 7                 | `analytics.spec.ts`: the request to the fake AI service holds no client's name               |
| 8                 | `phone-layout.spec.ts`; by hand in the preview                                               |

## Deviations log

| Date       | What changed from the plan                                                                                                                       | Why                                                                                             |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| 2026-12-28 | Walk-ins are matched by the digits of their phone number, on the Clients tab too. More files: `clients-panel.tsx`                                | Numbers are typed by hand, so a returning walk-in could look new, and be listed twice           |
| 2026-12-28 | A weekday with no saved hours counts as 9:00 to 18:00. More files: `slot-grid.ts`, `slots.server.ts`                                             | Booking already offers those hours; analytics treated the day as closed                         |
| 2026-12-28 | Sales by service are grouped by name, not by menu entry. A renamed service shows under both names                                                | A ticket keeps the service's name but not which one on the menu it was; no database change here |
| 2026-12-28 | The columns are now "Sold" and "Visits". A ticket without an appointment is a visit too                                                          | Choice 3 counted appointments, but sales now include tickets that have none                     |
| 2026-12-28 | A refund lowers the money and the average, not the count                                                                                         | The visit happened, and a refund of an older sale would make the count negative                 |
| 2026-12-28 | `analytics-insights.server.ts`: the briefing's wording for these sales changed in phase 3, not 4                                                 | It described them as booked revenue, which they no longer are                                   |
| 2026-12-28 | More files: `fake-stripe.mjs`, `helpers.ts`, `playwright.full.config.ts`. The fake AI service now writes a briefing and records what it was sent | The test for criterion 7 needs both                                                             |
| 2026-12-28 | The note under the capacity chart moved out of the part that scrolls sideways                                                                    | On a phone it was cut off. Seen in the screenshots                                              |

## Review decisions

2026-12-28, whole branch against `origin/main` (Claude against `REVIEW.md`, and Codex):

| Finding                                                                                          | From              | Decision                                                                                                                                              |
| ------------------------------------------------------------------------------------------------ | ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| A saved briefing stays when sales move between services or providers but the totals don't change | Codex             | Agreed and fixed, with a test in `analytics.spec.ts`                                                                                                  |
| The same when the number of sales changes but not the money                                      | Codex, second run | Agreed and fixed: the counts are compared too. The whole text isn't, because parts of it change daily and each rewrite is a paid AI call              |
| Capacity should be zero when no provider is active                                               | Codex             | Disagreed. Booked time from before the team was paused would show as 0% of 0 hours. At least one chair is deliberate and tested; the spec now says so |
| A sale in the range, voided after the range ends, would count twice                              | Codex, final run  | Can't happen now: every range ends at the present moment, so a void is always inside it. Must be handled when change 3 adds custom dates              |
| The capacity note is cut off on a phone                                                          | Claude            | Fixed, with a test in `phone-layout.spec.ts`                                                                                                          |
