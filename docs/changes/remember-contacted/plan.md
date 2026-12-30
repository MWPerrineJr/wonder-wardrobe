# Plan: remember who was contacted

Branch: `remember-contacted` · From: intent.md (2026-12-29) · Approved by: Michael on 2026-12-29

Starts from `analytics-deeper-detail` (pull request #36), which must be merged first.

## The page

```
Overdue clients
No visit in 45 days or more, and nothing booked. Highest spending first.

Dana R.     62 days ago · 9 visits · $540          [Email] [Text]
Lee M.      48 days ago · 4 visits · $210                  [Text]

Contacted in the last 14 days (2)
Sam T.      Contacted today                                [Undo]
Ari K.      Contacted Dec 21                               [Undo]

In the last 90 days you contacted 12 clients. 5 booked within 30 days, worth $310.
3 more still have time.
```

In the Clients tab, "Contacted Dec 21" shows under the client's last visit.

## Choices to check

1. **14 days** before a contacted client who hasn't booked is back in the list.
2. **30 days** to book after being contacted. Later bookings don't count.
3. **90 days** of results, whatever dates are chosen below, because this part of the page is about now.
4. **"Worth" is the list price of the first booking made after the contact.** It's an expected amount,
   because the visit may still be ahead. It isn't added to any money figure on the page.
5. **A tap counts as contacted.** The app can't see whether the message was sent, so there's Undo.
6. **The Clients tab records it without the Analytics plan**, because its buttons work without the
   plan today. The results are only on the analytics page, which needs it.
7. **The Privacy Policy gets one line** under "What we collect": "When a shop contacts you to invite
   you back: the date. We don't keep the message." Michael approves the wording.

## How it's stored

A new table, `client_contacts`: the shop, a booking, the shop's date and the time.

It points to **the client's latest booking, not to the client**. The app already works out who a
booking is for (`clientKey`), also for walk-ins, who have no account and are known by phone number.
So no name or number is copied. "Delete my account" already empties the person's details on their
bookings, and the contact then leads to nobody, with no change to the deletion code.

## Files that change

- `drizzle/migrations/0027_client_contacts.sql`, with its journal entry; `integrations/supabase/types.ts`
- `src/lib/client-contacts.ts` (new in phase 2, with a test): who was contacted when, and what came of it
- `src/lib/client-contacts.functions.ts` (new): record and undo
- `src/lib/clients.server.ts`, `clients.ts`, `fill-week.server.ts`, `fill-week.functions.ts`
- `src/components/recall-buttons.tsx`, `clients-panel.tsx`, `analytics/fill-week.tsx`
- `src/routes/privacy.tsx`, `src/lib/legal.ts`, `docs/spec.md` R9 and R11
- `supabase/tests/`: a new file for the table, and `60_account_deletion.sql`
- `e2e/full/analytics.spec.ts`, `test-shops.spec.ts`, `phone-layout.spec.ts`

## Places that read or change these records (R2)

| Place                                                  | What it needs                                                              |
| ------------------------------------------------------ | -------------------------------------------------------------------------- |
| `RecallButtons` in `clients-panel.tsx` (list, details) | Both record the contact                                                    |
| `RecallButtons` in `analytics/fill-week.tsx`           | Records it, and the list refreshes                                         |
| `clients.server.ts` `loadClients`                      | Also reads the booking's id and when it was made. Shared by the next three |
| `clients.functions.ts` `listClients`                   | The date of the last contact                                               |
| `fill-week.server.ts` `loadFillWeek`                   | Splits overdue clients in two, and adds the results                        |
| `client-return.functions.ts` `getClientReturn`         | Nothing: checked that its figures stay the same                            |
| `anonymize_customer_records`                           | Nothing: proved by a database test                                         |
| Deleting a shop                                        | Its contacts are deleted with it, by the table's own rule                  |

## Order of work

### Phase 1: the record — built, except the try on a phone

The table, its access rules and database tests. Then record and undo, which check the owner on the
server and find the client's latest booking there. The browser only says which client.

The Email and Text buttons already save the contact. **Still to do:** the try on a phone, which needs the table in the hosted
database first.

### Phase 2: the list — built

Contacted clients move out of the overdue five, with Undo. The Clients tab shows the date.

### Phase 3: what came of it — built

The results line, the spec, the privacy line, phone layout, screenshots in light and dark, all
checks, reviews.

## Risks

- **A phone may drop the save** when it switches to the text app. The save starts on the tap and is
  told to finish in the background (`keepalive`). Automated tests can't prove this: tried by hand
  on an iPhone, and on an Android phone if there is one, at the end of phase 1.
- **The live database isn't updated yet when the code is.** If contacts can't be read, the overdue
  list and the Clients tab still show, without them. Tested.
- **Two taps at once** must not make two records: one per booking and day, kept by the database.
- **A walk-in who later makes an account** is two clients to the app, as today. Their booking then
  isn't counted as a result. The page undercounts rather than overcounts.
- **"Because of" instead of "after":** the wording is checked in a test.

## Alternatives considered and rejected

- **Store the client's account or phone number on the contact:** simple to read, but it copies phone
  numbers of walk-ins, and the deletion code would have to find them.
- **Save it as a private note:** no new table, but walk-ins can't have notes, notes are free text, and
  owners could edit or delete what the results are counted from.
- **Remember it in the browser only:** no database change, but the phone and the computer would
  disagree, and it's lost when the browser's data is cleared.
- **Ask "Did you send it?" after each tap:** more exact, but one more step for every client.
- New dependencies: none.

## Proof

| Success criterion | Proved by                                                                                    |
| ----------------- | -------------------------------------------------------------------------------------------- |
| 1                 | `scripts/check.sh`                                                                           |
| 2                 | `analytics.spec.ts`: tap twice, one record; the database test for one per day                |
| 3                 | `client-contacts.test.ts`: day 14 and day 15; `analytics.spec.ts`: the sixth client moves up |
| 4                 | `analytics.spec.ts`                                                                          |
| 5                 | `client-contacts.test.ts`: before, day 30, day 31, cancelled, no-show, two contacts          |
| 6                 | `client-contacts.test.ts` and `analytics.spec.ts` with a walk-in                             |
| 7                 | `60_account_deletion.sql`                                                                    |
| 8                 | `analytics.spec.ts` calls each server function as another owner; the new database test       |
| 9                 | By hand on a phone                                                                           |

## Deviations log

| Date       | What changed from the plan                                                                                                                        | Why                                                                                                                  |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| 2026-12-30 | Recording and undoing also refuse the other kind of shop (R28), proved in `test-shops.spec.ts`                                                    | The preview may use the same database as the live site, so a tap there must not write to a real shop                 |
| 2026-12-30 | When the save fails, the page says "This contact may not have been saved."                                                                        | The plan didn't say what the owner sees. "May not", because a phone can lose the answer after the server saved it    |
| 2026-12-30 | "Contacted in the last 14 days" names the newest five, then "And 2 more in Clients." It also has clients who weren't overdue or have booked since | A busy fortnight would make the card very long. Undo is for a tap just made, and the heading says everyone contacted |
| 2026-12-30 | When everyone overdue was contacted, the list says "Nobody else to contact right now." "See all in Clients" still counts everyone overdue         | The plan didn't say. The link opens the Clients tab, whose "Needs a recall" lists them all                           |
| 2026-12-30 | The results line says "5 booked within 30 days after that, worth $310 at list prices"                                                             | The mock-up's wording didn't say "after", which the intent asks for, or what the amount is                           |
| 2026-12-30 | A booking that still waits for its online payment doesn't count as booked                                                                         | It may never be finished                                                                                             |
| 2026-12-30 | The policies' "last updated" date is December 30, 2026                                                                                            | The Privacy Policy changed                                                                                           |
| 2026-12-30 | The table goes in first, in its own pull request (branch `client-contacts-database`)                                                              | The hosted database needs it before the code that uses it is published                                               |
| 2026-12-30 | The database also checks that a contact's booking is the shop's own, with a unique index on `bookings (id, shop_id)`                              | Codex's finding: a wrong pair would show a record to another owner. Michael chose to fix it now                      |

## Review decisions

- Phase 1, 2026-12-30: Codex and Claude found nothing to fix. Before the merge, the spec (R9, R11) and
  the privacy line must be in, because the buttons already save the contact. Both are in phase 3.
- Phase 2, 2026-12-30: Codex found nothing. Claude's one nit, left as it is: the next client moves up
  as soon as a contact is saved, so a quick second tap could land on them. Undo covers it.
- Phase 3, 2026-12-30: Codex and Claude found nothing to fix. Checked in light and dark, on a phone's
  width and a computer's.
- The table's pull request, 2026-12-30: Codex asked for the shop-and-booking rule (added), then for it to
  be a new migration. Claude disagreed: `0027` had only run in the local test database.
