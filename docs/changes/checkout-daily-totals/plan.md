# Plan: checkout and daily totals (back office 1b)

Branch: `checkout-daily-totals` · From: intent.md (2026-12-24) · Approved by: Michael on 2026-12-24

## Approach

One module works out a ticket's totals (`src/lib/sale-totals.ts`). The browser uses it to show
the ticket; the server uses it again, with prices and settings it read itself, to decide what
is saved. A database function then saves the sale, its lines and its payments together, so a
failure can't leave half a sale.

## Choices to check

1. **Online money keeps its own dates.** A deposit counts on the day it was paid, not the day
   of the visit. Bookings don't record that day now, so they gain `paid_at` and `refunded_at`.
   Older ones are filled in from the booking and cancellation times, which can be up to about
   two hours off for a payment.
2. **Tax is worked out after discounts**, and listed prices don't include it. The owner sets
   the rate and whether it applies to services, products or both.
3. **Void or refund.** A void undoes a whole sale and is offered only on the same day, before
   the day is closed. The appointment goes back to confirmed. After that, it's a refund: chosen
   lines and the tip, dated the day it's given.
4. **A deposit goes back through Stripe only by cancelling the appointment**, before it's
   checked out. After that the shop can refund the whole service itself, deposit included
   (changed 2026-12-24, see Review decisions). An appointment with a sale can't be cancelled or change status until the sale is voided.
5. **A deposit larger than the total** stops the checkout, with a message to lower the discount.
6. **Closing a day doesn't lock it.** A later sale or refund that day shows as "added after
   closing", and the owner can close again. Each count is kept.
7. **An offline shop** can download its sales, but can't check anyone out.

## Records

One migration, `0021_sales.sql`, with its `meta/_journal.json` entry. Lovable has followed our
last migrations with its own `apply_pending` file, so expect a `0022`.

- `sales`: shop, booking (optional), kind (`sale`, `void`, `refund`), the sale it corrects,
  shop date, totals, tax rate used, request id, time. Unique: request id per shop, and one
  sale that isn't voided per booking.
- `sale_items`: name, price, quantity, service or product, provider (id and a copy of the
  name), discount share, tax.
- `sale_payments`: `cash`, `own_card` or `other`, and the amount.
- `day_closings`: shop date, expected cash, counted cash, note, time.
- `shops`: tax rate in thousandths of a percent (8.875% must fit), what it applies to, cash
  discount percentage. Owners can write to `shops` directly, so the limits are database checks.
- `bookings`: `paid_at`, `refunded_at`.

Owners can read their own shop's new tables. Only the server writes, through
`record_sale(...)`, which only the service role can call. It locks the booking, checks that the
lines and payments add up, and refuses a second sale or a refund above what's left.

## Places that read or change these records (R2)

| Place                                            | What it needs                                          |
| ------------------------------------------------ | ------------------------------------------------------ |
| `payments-webhook.server.ts` (paid, late refund) | Save `paid_at` and `refunded_at`                       |
| `booking-cancellation.server.ts` `cancelBooking` | Refuse when a sale exists; save `refunded_at`          |
| `provider.functions.ts` `setBookingStatus`       | Refuse when a sale exists                              |
| `provider.functions.ts` `getMyProviderRange`     | Say whether the viewer owns the shop and a sale exists |
| `account.functions.ts` (customer cancels)        | Goes through `cancelBooking`; test the message         |
| `analytics.server.ts` `collectedRevenue`         | Add sales, and kept late fees, which it misses today   |
| `shop-deletion.server.ts` `SHOP_CHILD_TABLES`    | Add `sales` and `day_closings`                         |
| `anonymize_customer_records`, `account-deletion` | No change: sales hold no customer details; test it     |
| `shops.functions.ts`, `booking.functions.ts`     | Show the cash discount on the shop page                |
| `owner.functions.ts` (services and team)         | Removing one keeps its past sale lines                 |
| `clients.ts`, MCP `list-shop-bookings`, walk-in  | No change                                              |

An appointment can be checked out when it's pending or confirmed, or completed with no sale.
One that's cancelled, a no-show or waiting for an online payment can't.

## Files that change

- `drizzle/migrations/0021_sales.sql`, `_journal.json`, `src/integrations/supabase/types.ts`
- `supabase/tests/98_sales.sql` (new)
- `src/lib/sale-totals.ts`, `day-totals.ts`, `sales-csv.ts` (new), each with unit tests
- `src/lib/checkout.functions.ts`, `daily-totals.functions.ts` (new)
- `src/components/checkout-dialog.tsx`, `daily-totals.tsx`, `checkout-settings.tsx`,
  `sales-download.tsx` (new)
- `src/routes/_authenticated/owner.tsx`: a "Sales" tab, and the download when offline
- `src/components/provider-schedule.tsx`: "Check out", for the owner only
- `src/routes/shop.$slug.tsx` and the analytics page
- `src/lib/email-templates/` shop offline notice: a link to the download
- The server files in the table above
- `e2e/full/checkout.spec.ts`, `daily-totals.spec.ts` (new)
- `docs/spec.md` (R31 checkout, R32 daily totals), `docs/STATUS.md`, privacy policy if its list
  of stored records needs it

## Order of work

Each phase ends with its tests passing. Each test is seen to fail first.

### Phase 1: records and sums — done

1. Spec R31 and R32.
2. `sale-totals.ts`: the design's example first, then tax, discounts, splits and rounding.
3. Migration, `record_sale` and `98_sales.sql`: who can read, who can write, two at once.
4. `paid_at` and `refunded_at` in the webhook and cancellation; shop deletion.

### Phase 2: check out — done

1. Settings: tax and cash discount.
2. Server function: owner only, right kind of shop, shop live, prices read on the server.
3. The ticket: from an appointment, or a new sale from the Sales tab.
4. Refuse cancelling or changing an appointment that has a sale.

### Phase 3: corrections and the day — done

1. Void and refund.
2. Daily totals and closing the day.

### Phase 4: download and the rest — done

1. CSV file, also when the shop is offline and in the reminder email. It leaves out customer
   names, and text that a spreadsheet would run as a formula is made safe.
2. Money received in analytics; cash discount on the shop page.
3. Full checks, reviews by Claude and Codex, screenshots in light and dark, STATUS.

## Before building

- Merge PR #20 first: both change `spec.md` and `shop.$slug.tsx`, and the new screens need its
  light colors.
- The processing fee release is still waiting for its refund test. Publishing releases
  everything on `main`, so don't merge this until that release is out.

## Work packages

Solo build: the phases share the same files.

| ID  | Owns (files) | Depends on | Size | Skill |
| --- | ------------ | ---------- | ---- | ----- |

## Risks

- Counting a deposit twice: sales store only what was paid at checkout; tested in both totals.
- Browser and server disagreeing: if the total the owner saw differs from the server's, for
  example after a price change, nothing is saved and the ticket refreshes.
- A sale landing on the wrong day: the shop's date is saved with it; tested near midnight and
  with a changed time zone.
- Changing cancellation, which refunds real money: the existing payment tests must still pass
  unchanged.

## Alternatives considered and rejected

- Totals worked out only in the database: the ticket would need a request for each keystroke,
  or a second copy of the sums.
- Separate inserts from the server: a failure part way leaves half a sale.
- Editing a finished sale: the history couldn't be trusted.
- New dependencies: none. The CSV file is a few lines of code.

## Proof

| Success criterion | Proved by                                                     |
| ----------------- | ------------------------------------------------------------- |
| 1                 | `scripts/check.sh`                                            |
| 2                 | `sale-totals.test.ts`                                         |
| 3                 | `98_sales.sql`, `checkout.spec.ts`                            |
| 4                 | `98_sales.sql`; `checkout.spec.ts` calls the server functions |
| 5                 | `day-totals.test.ts`, `daily-totals.spec.ts`                  |
| 6                 | `98_sales.sql`, `checkout.spec.ts`                            |
| 7                 | `sales-csv.test.ts`, `daily-totals.spec.ts`                   |
| 8                 | `98_sales.sql`, `shop-deletion.spec.ts`                       |
| 9                 | by hand in the preview                                        |

## Refusal messages

Each is proved through the server function in `checkout.spec.ts` or `daily-totals.spec.ts`, or in
the database by `98_sales.sql`.

| Message                                                             | Proved in                                                    |
| ------------------------------------------------------------------- | ------------------------------------------------------------ |
| You don't own this shop.                                            | `checkout.spec.ts`, all seven functions, three kinds of user |
| This test shop only opens in the preview.                           | `test-shops.spec.ts`                                         |
| Your shop is offline. Choose a plan to check clients out.           | `checkout.spec.ts`                                           |
| A price or setting just changed. Check the new total and try again. | `checkout.spec.ts`                                           |
| The payments don't add up to the amount to pay.                     | `checkout.spec.ts`                                           |
| The online deposit is more than the total. Lower the discount.      | `checkout.spec.ts`                                           |
| The discount is more than the services and products.                | `checkout.spec.ts`                                           |
| That service isn't on your menu any more.                           | `checkout.spec.ts`                                           |
| This appointment is already checked out. / can't be checked out.    | `checkout.spec.ts`                                           |
| This appointment is checked out. Void its sale first.               | `checkout.spec.ts`                                           |
| This appointment just changed. Refresh and try again.               | `98_sales.sql`                                               |
| This was already saved. Check today's sales.                        | `98_sales.sql`                                               |
| This sale was already voided or refunded.                           | `98_sales.sql`                                               |
| That day is over or closed. Refund the sale instead.                | `98_sales.sql`                                               |
| That's more than is left to refund. / Choose something to refund.   | `98_sales.sql`                                               |
| That day hasn't happened yet.                                       | `daily-totals.spec.ts`                                       |

## Release steps

1. Wait until the processing fee release is live.
2. Merge. Check that Lovable applied `0021_sales` **before** publishing: the dashboard and the
   shop page read its new columns, and fail without them. To check, run
   `SELECT count(*) FROM public.sales;` and `SELECT cash_discount_basis_points FROM public.shops LIMIT 1;`:
   both must answer without an error.
3. In the preview, on a test shop: criterion 9, then publish.

## Review decisions

- Codex, 2026-12-24, first review: nothing to fix.
- Codex, 2026-12-24, second review, after the refund change: said the Sales tab can't load, because
  `corrected:corrects_sale_id!inner(...)` in `daily-totals.functions.ts` isn't a valid embed.
  **Not accepted:** the API accepts a foreign key's column name there. The same query against the
  local API answered 200 with the right rows, and `daily-totals.spec.ts` loads the tab.
- Claude, 2026-12-24, fixed: a service partly paid by an online deposit couldn't be refunded at
  checkout, and once its day was over the deposit couldn't be returned in the app at all. Michael
  agreed the same day: the owner refunds the whole line, deposit included, by cash, card reader or
  other. The deposit can't go back twice, because the appointment stays checked out.

## Deviations log

| Date       | What changed from the plan                                                                            | Why                                                                                                |
| ---------- | ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| 2026-12-24 | A trigger on `bookings` protects a checked out appointment, instead of a check in each function       | It covers every path, and two requests at once                                                     |
| 2026-12-24 | If the appointment's time was taken since, a void leaves it completed                                 | The database refuses a second booking at that time; it can still be checked out again or cancelled |
| 2026-12-24 | A retry with a changed ticket is refused, not answered with the first sale                            | The owner would think the change was saved                                                         |
| 2026-12-24 | The privacy policy lists sale records, dated December 24, 2026; the AI briefing says "money received" | Both described the old behaviour                                                                   |
| 2026-12-24 | A refund can include the online deposit                                                               | The first rule left no way to refund a service that had one                                        |
