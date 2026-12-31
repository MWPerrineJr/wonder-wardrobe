# Plan: pay by phone

Branch: `phone-payments` · From: intent.md (2026-12-31) and spec.md (`c459df0`) · Approved by: Michael, 2026-12-31

## What people see

The owner, at checkout:

```
Paid with
[Pay by phone]  [Cash]  [Own card reader]
[Cash App]  [Venmo]  [Square]  [Other]  [Split]        only the links the shop has saved

Pay by phone
  [ QR code ]    $45.00 plus the tip they choose
  Waiting for payment…                                 [Cancel]
  Paid: $54.00, with a $9.00 tip                       [Done]

Cash App
  [ QR code ]    $45.00 to $thecut
  Check your Cash App first.                           [I got it]  [Back]
```

The client, on their own phone (`/pay/<token>`, no sign-in):

```
The Cut
Haircut $40.00 · Beard oil $5.00
Add a tip?   [15%] [20%] [25%] [Other] [No tip]
[Pay $54.00]                                           opens Stripe's payment page
```

On the Payments tab, "Your payment links": Cash App, Venmo, PayPal and Square, each optional.

## How a phone payment works

1. The owner taps Pay by phone. The server prices the ticket as `completeSale` does and saves it as
   a waiting payment with a secret link. The ticket is locked while it waits.
2. The client picks a tip. The server adds it to the saved amount and opens a Stripe payment page to
   the shop's payout account, with the processing fee, as online bookings do.
3. One database function, `settle_phone_payment`, marks the payment paid and saves the sale in the
   same step, once. Stripe's message calls it. So does the owner's screen, which asks Stripe every
   few seconds, so a late or lost message doesn't hold up the chair.
4. If the sale can't be saved, because the appointment was cancelled or already checked out, the
   client gets everything back and the owner is told.
5. Cancelling closes Stripe's page first. If Stripe says it was already paid, the sale is saved
   instead. A waiting payment ends by itself when Stripe's page expires.

Each payment stores the company (`stripe` for now) and that company's payment ID. A later "Connect
Square" would call the same function.

Refunds and voids of a phone sale are recorded first, and the same step saves that the money is still
to be sent (`phone_refunds`). Then Stripe is asked, with a key per refund, so a second try can't
refund twice. Until Stripe accepts it, the day's page says it isn't finished and offers to try again.
At most what was paid by phone goes back that way; an online deposit in the refund is handed back by
the shop, as today. The shop doesn't get the processing fee back, as today; when we refund because
the sale couldn't be saved, it does.

## The shop's own links

Only the four companies' own addresses are accepted, checked on the server. PayPal and Venmo describe
how to add the amount to a link. Cash App ignores it, and for
Square we found nothing about saved links, so with those two the client types it. The amount is always shown in words too. These
sales are saved like cash, with the company's name as the method.

## Three pull requests

1. **The table** (database only). Lovable applies it before any code needs it.
2. **The shop's own links.** Small, no fee and no Stripe, so shops can use it first.
3. **Pay by phone.**

## Order of work

### Phase 1: database — done (#53, applied 2026-12-31)

`drizzle/migrations/0031_phone_payments.sql`, tests in `supabase/tests/99_phone_payments.sql`.

1. `phone_payments`: the ticket, the secret token, the company and its ids, test or live, tip, fee and
   status. Server only, and the server can't mark one paid.
2. `phone_refunds`: money owed back for a void or refund, made by the database itself.
3. `shop_payment_links`: one row per shop. The owner reads and the server writes.
4. `sale_payments` accepts `phone`, `cash_app`, `venmo`, `paypal` and `square`.
5. `settle_phone_payment`, the only way to mark one paid. It uses `record_sale`.
6. `refund_sale` splits a refund by phone from the rest.

### Phase 2: the shop's own links — done (#54, #55, #56)

1. The link rules (`src/lib/payment-links.ts`), the Payments tab, and the codes at checkout.
2. The new method names in day totals, the sales file and the accountant's file.
3. By hand, still to do: scan each company's code with a phone and check the amount.

### Phase 3: pay by phone — built and tested on `phone-checkout`

1. Start, watch and cancel, with a fake Stripe.
2. The client's page and the tip.
3. The webhook: a payment page without a booking, which it refuses today, goes to
   `settle_phone_payment`.
4. Refunds and voids through Stripe.
5. The processing fee in day totals, monthly profit and the accountant's file.

### Phase 4: release — wording and documents done, the rest to do

1. The Terms, Privacy Policy, `docs/spec.md` (R38) and `docs/back-office.md`.
2. Reviews, full checks, pull request. A preview test with two phones, then publish.

## Places that read or change these records (R2)

- Sales are written by `record_sale`, `void_sale` and `refund_sale` (`checkout.functions.ts`,
  `daily-totals.functions.ts`).
- Sales and methods are read by `sales-records.server.ts`, `day-totals.ts`, `daily-totals.tsx`,
  `sale-totals.ts`, `sale-labels.ts`, `checkout-dialog.tsx`, `sales-csv.ts`, `accountant-csv.ts` and
  `demo-shop.ts`.
- Processing fees come only from bookings today: `day-totals.ts`, `accountant-csv.ts`,
  `sales-records.server.ts`. Phone payments must be added to each.
- An appointment's status: `cancelBooking` must refuse, or end the wait first, while a phone payment
  is waiting.
- Removal: shop deletion closes any waiting page in Stripe; account deletion follows the same path.

## Risks

- **Paid twice.** One waiting payment per ticket and per appointment, enforced by the database.
  "I got it" and cash aren't offered while one is waiting.
- **Someone guesses a link.** The token is random and can only be used to pay. The page shows the
  shop, the items and the amount, never the client's name.
- **A refund is recorded but Stripe hasn't taken it.** The day's page says so until it has, and trying
  again is safe.
- **Disputed cards.** Stripe takes these from the platform, as with online bookings (R29).
- **Preview tests before publishing.** The published site may receive test messages it doesn't
  understand yet. The owner's screen asks Stripe itself, so the test still works.

## Alternatives considered and rejected

- A Stripe payment link per shop: the amount and the sale wouldn't be tied together.
- Sending the client straight to Stripe's page: shorter, but it has no tip choice.
- Connecting Square now: a second set of keys, messages and refunds before anyone has asked.
- New dependencies: none.

## Proof

| Success criterion       | Proved by                                                                   |
| ----------------------- | --------------------------------------------------------------------------- |
| 1. All checks           | `scripts/check.sh`                                                          |
| 2. Pay with a tip       | `e2e/full/phone-payments.spec.ts`, owner and client side by side            |
| 3. Recorded once        | Database tests; the same Stripe message twice, and with no message at all   |
| 4. Cancel while paying  | `phone-payments.spec.ts` with the fake Stripe answering "already paid"      |
| 5. Refund and void      | What the fake Stripe received, including a repeated request                 |
| 6. Payouts and fee      | `phone-payments.spec.ts`; the server function called straight               |
| 7. The shop's own links | Unit tests of the link rules; `e2e/full/payment-links.spec.ts`              |
| 8. Totals and files     | Unit tests of `day-totals`, `sales-csv` and `accountant-csv`                |
| 9. The client's page    | Screenshots on a phone, light and dark; a test that no client name is shown |

## Review decisions

- Codex, 2026-12-31 (database): a payment that became a sale can't be marked `refunded`. Not followed:
  that's intended. A sale can be refunded in parts, so its refunds are in `phone_refunds` and the
  payment stays `paid`. The migration now says so.

- Codex, 2026-12-31 (pay by phone): trying a failed refund again reused Stripe's repeat key, which gives
  back the failure. Fixed: an earlier refund is looked for first, and each later try has its own key.
- Codex, 2026-12-31 (pull request #57): an offline shop's owner couldn't try a failed refund again. Fixed,
  and further than it asked: the offline screen locks the Sales tab, so it now shows the money owed too.

## Deviations log

| Date       | What changed from the plan                                                                                  | Why                                                                                                    |
| ---------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| 2026-12-31 | Refunds are recorded before Stripe is asked, not after, in a new table, `phone_refunds`                     | The database's checks run before money moves, and an unfinished refund stays visible                   |
| 2026-12-31 | `refund_sale` changed                                                                                       | An appointment with an online deposit couldn't be refunded by phone: only part of it was paid that way |
| 2026-12-31 | No "Back" button on a link's code, and a split sale shows a code too                                        | Choosing another way to pay already goes back; a part paid in an app needs its code                    |
| 2026-12-31 | Two existing tests changed (`day-totals`, `sales-csv`)                                                      | They list every payment method, and there are four more                                                |
| 2026-12-31 | Refunding to the card is its own server function, `refundPhoneSale`                                         | `refundSale` keeps refusing "phone" as a typed method, so its test stays as it is                      |
| 2026-12-31 | Two more existing tests list the new method (`day-totals`, `sales-csv`) and one the fees (`accountant-csv`) | They list every column or method, and there is one more                                                |
| 2026-12-31 | Showing the code again ends the earlier wait                                                                | An owner who closed the screen could otherwise not start again for half an hour                        |
| 2026-12-31 | Unfinished refunds show on every day, not only the day they were made                                       | Yesterday's would be missed                                                                            |
| 2026-12-31 | Card, Apple Pay and Google Pay only                                                                         | Bank payments can take days, and the client leaves the chair                                           |
| 2026-12-31 | Cash App's code no longer carries the amount                                                                | Michael scanned one in the preview: it opened at $0                                                    |
