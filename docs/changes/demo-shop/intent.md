# Intent: a demo shop with three years of sample data

Branch: `demo-shop` · Author: Michael Perrine (owner) · Date: 2026-12-30 · Status: accepted
Source: Michael, 2026-12-30: "build a demo for clients showing a shop with simulated data for the past three years so we can highlight the features of the app"

## Problem

A shop owner who is thinking of signing up can't see what the app looks like in use. `/demo` is six steps of
text, and a new account starts empty. Its sample link opens the first live shop, which can be a customer's.

## Proposed outcome

`/demo` opens a made-up barbershop with three years of history, on the app's own screens. It serves two uses:

- **Alone, from a link:** a short guided tour of the highlights, then free to click around, and a
  "Start your free trial" button that's always in reach.
- **With Michael, in person or on a call:** no tour, a menu to jump between screens, and an address for each
  screen that can be bookmarked.

## Affected users, data and systems

Visitors to `/demo`, and Michael when he sells. The analytics, sales, expenses and clients screens, which
real owners use too. No tables, no payments, no email.

## Constraints

- "Sample data" is visible on every screen. Nobody in it is real: names are made up, addresses end in
  `example.com`, and phone numbers are 555-01xx.
- The demo never reads or writes the database, and never sends, charges or asks the AI service for anything.
- Real owners' screens show the same numbers as before.
- No new dependencies.

## Not in this change

- One chart over all three years. Analytics covers at most 366 days, and the demo shows what the app does.
- Editing in the demo, or demos for other trades, such as a nail salon.
- Counting who visits the demo.

## Success criteria

1. `scripts/check.sh` passes, and the existing analytics tests pass unchanged.
2. The sample data is the same for everyone on the same day, covers three years up to today, and its story
   holds: each year brings in more than the year before, and December is above that year's average month.
3. The numbers agree between screens: a month's sales equal the sum of its days, and analytics for that month.
4. A visitor who isn't signed in can open every demo screen, and no request goes to the database, Stripe, or
   the email or AI service.
5. Every button that would save, send or charge says it's a demo, and does nothing.
6. The tour can be finished, skipped and restarted, with the keyboard too. `/demo?tour=off` opens without it,
   and each screen has its own address.
7. It opens within 3 seconds on a phone, and every screen fits a phone, upright and sideways.
8. Michael approves screenshots in light and dark, on a phone and a computer.

## Decisions

- Both uses, alone and with Michael (Michael, 2026-12-30).
- The tour plays by itself, with floating notes that explain the screens and moving charts (Michael, 2026-12-30).
- A barbershop, because the live shop is one (Claude's call).
