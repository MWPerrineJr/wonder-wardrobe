# Plan: expenses and monthly profit

Branch: `expenses-profit` · From: intent.md (2026-12-24) · Approved by: Michael on 2026-12-25

## Choices to check

1. **Money counts when it moves.** A deposit counts in the month it was paid, not the month of the
   visit. This matches the daily totals.
2. **Tips are shown on their own line, outside profit.** In a one-person shop they're the owner's
   too, so the page also shows profit plus tips.
3. **Sales tax collected isn't income.** It's taken out and shown, because the shop owes it.
4. **Stripe's processing fees are taken out automatically.** The owner doesn't log them.
5. **Expenses can be edited and deleted**, unlike sales. They're the owner's own notes.
6. **Repeating expenses** are monthly only. They're added when the owner opens the page or
   downloads the file, so no new daily job is needed. Changing one affects later months only.
7. **It lives in the Sales tab**, as Day, Month and Expenses. The dashboard already has ten tabs.
8. **Missing sales are pointed out.** The month shows how many completed appointments were never
   checked out, because their money isn't in the total.

## Example

| Month               |               |
| ------------------- | ------------- |
| Money received      | $4,200.00     |
| Sales tax collected | − $110.00     |
| Tips                | − $380.00     |
| Processing fees     | − $26.00      |
| Expenses            | − $1,640.00   |
| **Profit**          | **$2,044.00** |
| Profit plus tips    | $2,424.00     |

## Records

One migration, with the next free number and its `meta/_journal.json` entry.

- `expenses`: shop, date, category, supplier (optional), note (optional), amount, the repeating
  expense it came from (optional) and that month. Unique: one per repeating expense and month.
- `repeating_expenses`: shop, category, supplier, amount, day of the month, start and end month,
  and the last month added.
  A day past the end of a month becomes its last day.
- Categories: rent, supplies, products to resell, wages, insurance, licenses and training,
  marketing, software and phone, equipment, repairs, other.
- Owners can read their own shop's rows. Only the service role writes. Rows go when the shop does.

## Files that change

- `drizzle/migrations/` + journal, `supabase/tests/99_expenses.sql` (new)
- `src/lib/month-totals.ts`, `src/lib/expenses-csv.ts` (new, each with a test)
- `src/lib/expenses.schemas.ts`, `src/lib/expenses.functions.ts` (new)
- `src/components/expenses.tsx`, `src/components/month-totals.tsx` (new)
- `src/routes/_authenticated/owner.tsx`: Day, Month and Expenses in the Sales tab, and the
  download for an offline shop
- `e2e/full/expenses.spec.ts` (new), `e2e/full/phone-layout.spec.ts`
- `docs/spec.md` (a new rule), `src/lib/legal.ts` and the privacy page, the reminder email

## Places that read or change these records (R2)

The expense tables are new. The month reads `sales`, `sale_items` and `bookings` with the same
rules as `loadReceipts` and `getDaySales`, and changes none of them.

## Order of work

### Phase 1: records and sums — done

Migration and its tests, the month's sums, repeating dates.

### Phase 2: expenses — done

Add, edit, delete and repeat, from the server function to the page. Before a repeating expense is
changed, the server adds the months already due, so they keep the old amount.

### Phase 3: the month — done

Profit, the count of appointments not checked out, earlier months.

### Phase 4: download and the rest — done

1. The accountant's file, also for offline shops: done.
2. Deletion, privacy policy and other wording, the reminder email: done.
3. Screenshots and reviews: done.

## Release steps

1. Merge the migration by itself first and have Lovable apply `0025_expenses`. To check,
   `SELECT count(*) FROM public.expenses;` must answer 0, not an error.
2. Then merge the code that reads it: the preview runs `main` straight away.

## Risks

- The month and the days disagree: both use the same loading code, and a test adds up a month.
- A repeating expense added twice: the database refuses the second one.
- Owners take profit as a tax figure: the page says it's a record, not tax advice.

## Proof

| Success criterion | Proved by                                                                   |
| ----------------- | --------------------------------------------------------------------------- |
| 1                 | `scripts/check.sh`                                                          |
| 2                 | `month-totals.test.ts`                                                      |
| 3                 | `month-totals.spec.ts`: a month with a sale, a refund and an online deposit |
| 4                 | `99_expenses.sql`, `expenses.spec.ts`                                       |
| 5                 | `99_expenses.sql`, `expenses.spec.ts` through every server function (R1)    |
| 7                 | `shop-deletion.spec.ts`                                                     |
| 6 (the file)      | `accountant-csv.test.ts`, `accountant-file.spec.ts`                         |
| 8                 | `phone-layout.spec.ts`, screenshots                                         |
| 9                 | By hand in the preview                                                      |

## Deviations

| Date       | What changed from the plan                                                                                                                                          | Why                                                                                                                              |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-25 | The database works out the repeating dates (`add_repeating_expenses`), so there is no `repeating-expenses.ts`                                                       | One locked step: two pages at once take turns, and the dates aren't worked out in two places                                     |
| 2026-12-25 | A repeating expense remembers the last month it added                                                                                                               | Otherwise one the owner deleted would come back the next time the page opened                                                    |
| 2026-12-26 | The migration is `0025_expenses`, not 0023                                                                                                                          | 0023 and 0024 were used on `main` while this branch waited                                                                       |
| 2026-12-26 | The Sales tab's parts are called "By day" and "Expenses" (and later "By month")                                                                                     | A tab called "Day" has the same name as the date box inside it, which confuses screen readers                                    |
| 2026-12-26 | Stopping a repeat deletes it instead of giving it an end month                                                                                                      | The current month may not be due yet, and "stop" should mean now. What it added stays                                            |
| 2026-12-26 | A repeating expense can start in the past or the future, and has no note                                                                                            | A past start adds the months since. The table has no note column, so the form hides the field                                    |
| 2026-12-26 | More files: `expense-form.tsx`, `expense-fields.tsx`, `repeating-expenses.tsx`, `confirm-dialog.tsx`, `use-expense-fields.ts`, `months.ts`, `expense-categories.ts` | One file would have been over 500 lines                                                                                          |
| 2026-12-28 | The missing-sales count leaves out appointments paid in full online, and free ones                                                                                  | Their money is already in the month, or there is none                                                                            |
| 2026-12-28 | More files: `sales-records.server.ts`, `expenses.server.ts`, `checked-out.ts`, `month-totals.functions.ts`, `month-picker.tsx`                                      | The day and the month share one loader, the schedule and the count share one "checked out" rule, and both pages share the arrows |
| 2026-12-28 | The month's browser tests are in `month-totals.spec.ts`, not `expenses.spec.ts`                                                                                     | One file would have been over 400 lines                                                                                          |
| 2026-12-28 | The accountant's file has all the money in and out, by date, not only expenses. It's `accountant-csv.ts`, not `expenses-csv.ts`                                     | Michael chose it: its rows add up to each month's profit, so the accountant needs nothing else                                   |
| 2026-12-28 | More files: `accountant-file.functions.ts`, `accountant-download.tsx`, `csv.ts`, `download-button.tsx`, `accountant-file.spec.ts`                                   | The sales file and the accountant's file share the CSV rules and the button                                                      |

## Review decisions

- 2026-12-26, phase 1 records, Codex (`--base origin/main`): no findings.
- 2026-12-26, phase 2, Claude and Codex (`--uncommitted`): no findings.
- 2026-12-28, phase 3, Claude and Codex (`--uncommitted`): no findings.
- 2026-12-28, phase 4 and the whole branch, Claude and Codex (`--base origin/main`): nothing
  Important. Two nits from Claude. On an offline shop's page the downloads were below all the
  plans: Michael had a link added at the top. No automated test covers the offline email's
  wording: left, because both versions were read.
