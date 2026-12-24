# Design: checkout and daily totals (back office, piece 1)

Status: draft for approval, 2026-12-23. From `docs/back-office.md`. When a release
below starts, its part moves into `docs/changes/<branch>/` and `docs/spec.md`.

## Why

Owners can't see what the shop took in: only online prepayments are recorded. And
The Standing Chair pays Stripe's processing fee on those, because the shop is sent
the full amount.

Success: an owner checks a client out in under 30 seconds, closes the day with
totals that match the drawer, and is never surprised by a fee.

## What was decided (Michael, 2026-12-23)

- Three ways to pay: pay by phone through Stripe, the owner's Cash App, Venmo or
  PayPal link, and cash or the shop's own card reader.
- Stripe's fee comes out of the shop's payout, never out of a charge to the client.
- An optional cash discount.
- Owners are told about the fee explicitly. If they don't want it, they use their own
  payment methods, which is the default.

## Words

We call it the **processing fee**. We don't call it a surcharge: that word means a fee
added to the client's bill, which is barred on debit cards and restricted by state.

## Three releases

Each is its own branch and pull request, in this order.

### 1a. The processing fee, and telling owners

- Every online payment to a shop carries an application fee of 2.9% + 30¢, rounded up
  to the cent (`application_fee_amount`). Check it against your own Stripe pricing first.
- **An owner must accept the fee before Stripe payments work.** The payments screen
  shows this above "Connect payouts", with a box to tick:

  > **Payments through The Standing Chair have a processing fee.**
  > 2.9% + 30¢ of each payment, including any tip, comes out of your payout. On a $50.00
  > payment you receive $48.25. Your client pays $50.00, with nothing added.
  > If a payment is refunded, even because a client cancelled in time, the fee isn't
  > returned to you.
  >
  > You don't have to use it. Take cash, your own card reader, or Cash App, Venmo or
  > PayPal instead, and we charge no processing fee. Your provider may charge its own.
  >
  > [ ] I understand and accept the processing fee.

- The server saves who accepted, when, and which rate. Until then it takes no online
  payment for that shop: clients book without prepaying, as they do when payouts aren't
  connected. A higher rate needs a new acceptance.
- The same facts appear in: a "Payments and fees" section on `/owners`, Terms section 4,
  the prepayment settings, and an email to the owner after accepting. All of them read
  the rate from one constant, so they can't disagree.
- "The Standing Chair never holds your money" on that screen is rewritten to mention the
  fee.
- Refunds: the shop bears the fee, except when the app itself refunds a payment that
  arrived too late for its slot. Then the fee goes back to the shop.

### 1b. Checkout and daily totals

```
Check out: Dana R.                       Haircut with Sam
  Haircut                                       $50.00
  Beard oil                                     $18.00
  + Add service   + Add product
  Discount                                        $0.00
  Tax (8.25% on products)                         $1.49
  Tip                                            $10.00
  Deposit already paid                          -$12.50
  ---------------------------------------------------
  To pay                                         $66.99
  [ Cash ]  [ Own card reader ]  [ Other ]
```

- Opens from an appointment, or as a new sale with no appointment. Finishing an
  appointment's sale marks the appointment completed.
- One sale can be split across payments. Each line belongs to a provider or to the shop,
  and the tip to a provider, so piece 2 can work out pay.
- **Tax:** the owner sets one rate and which lines it applies to. We don't decide what's
  taxable.
- **Cash discount:** off by default. The listed price is the card price, and the owner
  sets a percentage off. It applies when the whole balance is paid in cash, to services
  and products less any deposit, never to tax or tip. The shop page and the checkout
  both state it.
- **Close the day:** totals by method and provider, tips, tax, refunds, processing fees and
  late fees kept, on the shop's clock. The owner enters the cash counted and sees the
  difference.
- **Corrections:** a finished sale is never edited. It's voided or refunded by a new entry.
- **Download:** all sales as a CSV file, also for an owner whose plan has lapsed, and
  linked from the reminder sent before a shop is deleted and beside "Delete shop".
- Analytics shows money received next to booked value.

### 1c. Pay by phone and payment links

- **Pay by phone** shows a QR code. The client's phone opens a page with the total and tip
  choices, then Stripe's payment page. The owner's screen turns to "Paid" by itself. The
  owner sees "You receive $…" before showing the code.
- The link is random, works for one sale and expires. Only Stripe's confirmation marks a
  sale paid, never the browser.
- **Cash App, Venmo or PayPal:** the owner saves the link once. Checkout shows it as a QR
  code and the owner confirms the money arrived. The settings say to use a business
  account.
- Without Stripe connected and the fee accepted, checkout shows only the shop's own
  methods, and nothing looks broken or missing.

## Records

- `sales`: shop, booking (optional), totals, status, times, and the shop's test flag rule.
- `sale_items`: a copy of the name and price, provider, taxable or not.
- `sale_payments`: method, amount, fee, Stripe ids and mode, refunds.
- `day_closings`: date, expected, counted, note.
- On the shop: tax rate, cash discount, payment links, fee acceptance (who, when, rate).

Deposits stay on `bookings` and are read from there, so no money is counted twice. Sales
don't copy the customer's name.

## Rules

- The server works out every total and writes every record; the browser only displays.
- Only the shop's owner can check out and see totals, until staff sign-in (piece 5).
- Test and real shops stay apart (R28). Deleting a shop deletes its sales; deleting a
  customer's account leaves the sale without their name.
- Processing fees are the shop's cost and are never taken from a provider's tip.

## Not in this piece

Card readers run by the app, Square, stock counts, staff pay, gift cards, QuickBooks.

## Approaches considered

- **Fee from the payout (chosen):** clear, works in every state, clients pay the listed
  price. The shop receives a little less.
- **Surcharge on the client:** rejected. Barred on debit cards, restricted by state.
- **Shop's own Stripe account charged directly, so Stripe bills the shop:** no fee for us to
  collect, but it means rebuilding payouts, refunds and webhooks.

## My calls, to check

1. The rate is flat. Some cards, such as international ones, cost more, and The Standing
   Chair covers the difference.
2. Stripe may also charge the platform for connected accounts and payouts. This fee
   doesn't cover that: look at the Connect lines in your Stripe billing.
3. When a client disputes a charge, Stripe takes the money and its dispute fee from The
   Standing Chair. The terms will make the shop responsible, but collecting it is by hand
   for now.
4. Terms section 17 promises notice of changes. With no other shops yet this can start at
   once; if one signs up first, that owner gets the notice.
5. The new terms, fee wording and cash discount need a lawyer's look before other shops
   rely on them.

## How we'll know it works

- 1a: the fee is on every deposit; no acceptance means no online payment, tried against the
  server itself; refunds move the right amounts; the wording matches the rate everywhere.
- 1b: totals, split payments, tax, discount, deposit, void and refund are tested to the
  cent; a day that crosses a clock change adds up; one owner can't see another's sales.
- 1c: a sale is marked paid only by Stripe's message, once, even if it arrives twice; a
  used, expired or guessed link does nothing.
- All of it with the fake Stripe, then by hand in the preview with a test card.
