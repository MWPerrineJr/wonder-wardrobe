# Intent: expenses and monthly profit (back office 3)

Branch: `expenses-profit` · Author: Michael (owner) · Date: 2026-12-24 · Status: accepted
Source: `docs/back-office.md`, piece 3, moved ahead of staff pay because the first shops have one person

## Problem

The app shows what a shop took in, but not what it spent, so an owner can't see what they made
without a spreadsheet.

## Proposed outcome

An owner logs spending on their phone in a few seconds, sees what the shop made each month, and
downloads one file for their accountant.

## Current baseline

Paper, a bank statement or a spreadsheet.

## Affected users, data and systems

Shop owners. New expense records, the Sales tab, shop deletion, the reminder email about it, and
the privacy policy.

## Constraints

- Money is whole cents. Only the server writes, and it checks who is asking.
- Only the shop's owner sees expenses and profit.
- Months follow the shop's clock. Test and real shops stay apart (R28).
- It's a record, not tax advice, and the page says so.
- No new dependencies.

## Not in this change

- Receipt photos: they need private storage, deletion rules and a privacy update of their own
- Staff pay (piece 2). Until then, wages are an expense category
- Stock, bank or QuickBooks connections, mileage, yearly tax estimates

## Success criteria

1. `scripts/check.sh` passes.
2. The example in `plan.md` comes to $2,044.00, and unit tests cover refunds, tax, tips, fees and
   a month with a loss.
3. A month's money received equals the sum of its daily totals.
4. A repeating expense is added once a month, also when two pages open at the same time.
5. Another owner, a provider, a customer and a visitor can't read or write a shop's expenses.
6. An owner whose shop is offline can download the file.
7. Deleting a shop deletes its expenses.
8. The page fits a phone in both themes, with screenshots saved in this folder.
9. By hand in the preview: an expense is added in under 15 seconds on a phone.
