# Intent: pay by phone

Branch: `phone-payments` · Author: Michael (owner) · Date: 2026-12-31 · Status: approved 2026-12-31
Source: `docs/back-office.md` ("Settle before piece 1", payment methods, decided 2026-12-23)

## Problem

At checkout the owner can only write down that cash, a card reader or something else was used. A
barber working alone, or renting a booth, with no card reader can't take a card in the app. Many
already use Cash App, Venmo, PayPal or Square, and have to show a code from another app and type the
sale in here afterwards.

## Proposed outcome

At checkout the owner's screen shows a QR code the client scans with their own phone:

- **Pay by phone:** the client adds a tip if they like and pays by card, Apple Pay or Google Pay. The
  sale is saved by itself, as paid. The money goes to the shop's payout account.
- **The shop's own link:** Cash App, Venmo, PayPal or Square. The owner sees the money arrive in that
  app and taps "I got it". The app charges no fee.

Every shop has this, booth renters included, because each renter has their own shop and payouts.

## Current baseline

Cash, own card reader and other, typed in by the owner. Only bookings can be paid online.

## Cost of being wrong

- Marked paid when it isn't: the shop loses the money for a cut.
- Paid but not marked: the client is asked to pay twice.

## Affected users, data and systems

Shop owners and booth renters; clients at the chair, who need no account; Stripe Connect; the
payments webhook; sales, day totals, monthly profit and the accountant's file; the Terms and Privacy
Policy.

## Constraints

- A payment is recorded once, however many times Stripe or the owner's screen reports it.
- The server works out every amount. The client can only add the tip.
- Pay by phone needs payouts connected and today's processing fee accepted (R29). The shop's own
  links need neither.
- Test and real shops stay apart (R28). The app never sees or stores card numbers.
- The app never says a payment through the shop's own link was confirmed: the owner did that.
- No new dependencies: the QR code library is already used for the shop's public link.

## Not in this change

- Connecting a Square, PayPal or Cash App account so its payments confirm themselves. The payment
  records will name the company, so this can be added later.
- Tap to Pay on the owner's phone, and card readers.
- Splitting one sale between pay by phone and another method.
- Texting or emailing a payment link to a client who has left.

## Success criteria

1. `scripts/check.sh` passes.
2. A client scans the code, adds a tip and pays. One sale is saved with that tip, and the owner's
   screen says "Paid" within a few seconds without a refresh.
3. Stripe's message arriving twice, late or at the same moment as the owner's screen checks leaves
   one sale. If the message never arrives, the owner's screen still finds the payment.
4. If the owner cancels just as the client pays, either the sale is saved or the client is refunded
   in full. Money is never kept without a sale.
5. Refunding or voiding a phone sale sends the money back to the client's card, once.
6. Without payouts, or without accepting the fee, pay by phone isn't offered and says why.
7. A link to any other website is refused. The owner's own link shows as a code, with the amount to
   pay, and nothing is saved until the owner taps "I got it".
8. Day totals, monthly profit and the accountant's file show each method and the processing fee.
9. The client's page works signed out on a phone, in light and dark, and shows nothing about the
   client or the shop's other sales.

## Decided

- The client adds their own tip on their phone: 15%, 20%, 25%, another amount or no tip, with nothing
  chosen beforehand (Michael, 2026-12-31).
