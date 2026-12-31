# Back office: the plan

Status: draft, 2026-12-23. Nothing here is built. `docs/spec.md` stays the
authority on what the app does today.

## Goal

A shop owner can run the money side of the shop in the same place as the
bookings: what came in, who gets paid what, what was spent, what's left and what
needs reordering. "Back office" is the name owners see; "ERP" is not.

It works if an owner can close the day, pay the team and hand the accountant a
file without a spreadsheet. It fails if checking a client out is slower than
writing it on paper.

## How we work

- One piece at a time. Each has its own branch, design, approval, tests, reviews
  and release. The next starts when the last is live.
- Before each piece, list every place that reads or changes the records it
  touches (rule R2 in `CLAUDE.md`).
- First: release the 30-day trial and the extra free day, then light/dark mode.

## Order

| #   | Piece                           | The owner can…                                                              | Needs |
| --- | ------------------------------- | --------------------------------------------------------------------------- | ----- |
| 1   | Checkout and daily totals       | Record what each client paid, with tip, discount and tax, and close the day | -     |
| 2   | Staff pay                       | See what each provider is owed: commission, booth rent and tips             | 1     |
| 3   | Expenses and profit             | Log spending, see monthly profit and download a file for the accountant     | 1, 2  |
| 4   | Stock                           | Sell products, track supplies, get low-stock alerts and reorder lists       | 1, 3  |
| 5   | Staff sign-in, shifts, time off | Let staff see their own schedule and pay; bookings respect their hours      | 2     |
| 6   | Packages and gift cards         | Sell prepaid visits and gift cards, and redeem them at checkout             | 1     |
| 7   | Reports and AI                  | Ask what changed, which services make money and what to reorder             | 1-4   |

Pieces 5 and 6 can swap with 4 if owners ask for them sooner.

## The pieces

### 1. Checkout and daily totals

Design: `docs/back-office-1-checkout.md`.

Today "revenue" adds up the listed prices of booked appointments. Only online
prepayments are recorded as money received.

- **Check out** on an appointment opens a ticket with the service filled in and any
  online deposit already taken off. Add services or a product typed by hand, a
  discount, tax and a tip. Walk-ins and product-only sales work too.
- One sale can be split across payment methods (cash, card, other).
- **Daily totals** by payment method, provider and tips, on the shop's clock, with
  a cash count: expected, counted, difference.
- A finished sale is never edited. A mistake is voided or refunded as a new entry,
  so the history holds up.
- A sale keeps its own copy of service and provider names and prices, so later
  changes don't rewrite the past. It doesn't copy the customer's name, so "Delete
  my account" keeps working.
- Late fees kept from cancelled prepaid bookings count as money received.
- Analytics shows money received next to booked value. Older appointments have no
  sale, and aren't given a made-up one.
- Sales can be downloaded as a file, including by an owner whose plan has lapsed.

### 2. Staff pay

- Per provider: a commission percentage, booth rent, or both, with a start date so
  a rate change doesn't alter past pay.
- A pay summary for a chosen period: services, products, tips, rent, amount owed.
  The owner marks it paid, which locks it.
- It calculates and records. It doesn't move money, withhold tax or decide whether
  someone is an employee or a contractor.

### 3. Expenses and profit

- Expenses with date, category, supplier, amount and an optional receipt photo.
  Repeating ones, such as rent, are added each month.
- Monthly profit: money received, less refunds, staff pay and expenses. Sales tax
  and tips are shown apart, because they aren't the shop's income.
- A CSV file for the accountant. A direct QuickBooks link only if owners ask.

### 4. Stock

- Products for sale and supplies used up, with cost, price, supplier and quantity.
- A sale lowers stock; a refund can put it back. Every change is a logged movement
  with a reason, so a count can be explained.
- Low-stock alerts, a reorder list by supplier, and stock counts.
- Optional: supplies used per service, which gives profit per service.

### 5. Staff sign-in, shifts and time off

- Invite a provider by email. They see only their own schedule, clients and pay.
- Weekly shifts and time off per provider; booking and walk-ins offer only those
  times. Today every provider follows the shop's hours.

### 6. Packages and gift cards

- Prepaid visits and gift cards, redeemed at checkout, with a balance.
- Selling one is money owed to the client, not income, until it's used.
- Gift card expiry and refund rules vary by state: check them before the design.

### 7. Reports and AI

- Profit per service and provider, stock forecasts, and a monthly briefing built on
  the existing one. New read-only MCP tools for sales, stock and pay.

## Rules for every piece

- Money is whole cents. Only the server writes it, and checks who is asking.
- Owners see only their own shop. Customers never see back-office records.
- Test shops and real shops stay apart (R28).
- Dates follow the shop's clock (`src/lib/booking-time.ts`).
- Every new table is covered by shop deletion and account deletion.

## Settle before piece 1

1. **Payment methods.** Decided 2026-12-23, built 2026-12-31 (spec R31, R37, R38): checkout offers three. Pay by phone (a QR
   code to a Stripe payment page, marked paid automatically); the owner's Cash App,
   Venmo or PayPal link as a QR code (the owner confirms); cash or the shop's own card
   reader (recorded only). Stripe's
   processing fee comes out of the shop's payout; the owner must accept it first, or
   uses their own methods. An optional cash discount. No surcharge on clients.
2. **Deleted shops.** `shop-lifecycle` is designed to delete a shop 30 days after it
   goes offline, once `SHOP_DELETION_ENABLED=true`. Proposed: keep the rule, offer
   the sales download in the reminder email and beside "Delete shop", and keep the
   switch off until that exists.
3. **Plans.** Proposed: pieces 1 to 3 are in every plan. Decide on an add-on price
   for stock when it's designed.

## Fix with piece 1: Stripe's fee on deposits

Online deposits send the full amount to the shop with no platform fee
(`booking.functions.ts`, `transfer_data` without `application_fee_amount`). Stripe's
docs say the platform pays the processing fee on this kind of charge, so The Standing
Chair pays it on every deposit: https://docs.stripe.com/connect/destination-charges

## Left out

Payroll tax filing, a full accounting ledger, loans, and several locations under
one set of books.
