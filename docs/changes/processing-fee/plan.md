# Plan: the processing fee, and telling owners

Branch: `processing-fee` · From: intent.md (2026-12-23) · Approved by: Michael on 2026-12-23 (design)

**Goal:** the shop, not the platform, bears Stripe's fee, and every owner knows it first.

**Architecture:** one plain module holds the rate, the math and the "is this accepted?"
rule. One server helper decides whether a shop takes online payments; the booking page and
the booking itself both ask it. Acceptances are an append-only table only the server writes.

## Files that change

- `src/lib/processing-fee.ts` (new) + test: rate, math, acceptance rule
- `drizzle/migrations/0019_processing_fee.sql` (new) + journal, `supabase/tests/97_processing_fee.sql` (new)
- `src/integrations/supabase/types.ts`: the new table and column
- `src/lib/online-payments.server.ts` (new): `onlinePaymentAccount(admin, shopId, env)`
- `src/lib/processing-fee.functions.ts` (new): read and accept; `owned-shop.server.ts` (new):
  the ownership check, moved from `payouts.functions.ts` so both use it
- `src/lib/booking.functions.ts`, `payouts.functions.ts`, `booking-refund.server.ts`,
  `payments-webhook.*`, `shop-deletion.server.ts`
- `src/hooks/use-fee-acceptance.ts` (new), `src/components/processing-fee-notice.tsx` (new), `payments-panel.tsx`, `demo-tour.tsx`
- `src/routes/owners.tsx`, `terms.tsx`, `src/lib/legal.ts`
- `src/lib/email-templates/processing-fee-accepted.tsx` (new), `registry.ts`
- `e2e/full/processing-fee.spec.ts` (new), `e2e/full/helpers.ts`
- `docs/spec.md`, `docs/SETUP-BILLING.md`, `docs/data-mapping.md`

## Places that read or change these records (R2)

- `shop_payout_accounts`: `booking.functions.ts` (page and booking), `payouts.functions.ts`
  (connect, refresh, login link), `payments-webhook.server.ts` (account updates),
  `shop-deletion.server.ts`. Only the first two decide whether a payment is taken.
- Stripe refunds: `booking-cancellation.server.ts` (fee kept) and `refundLatePayment` in the
  webhook (fee returned), both through `refundBookingPayment`.

## Order of work

1. Rate and rule, test first — done
2. Table, column and database tests — done
3. Server: fee on checkout, acceptance required, late refunds — done
4. What owners see: payments screen, `/owners`, Terms, email — done
5. Browser tests, spec and docs, every check — done

## Work packages

| ID  | Owns (files) | Depends on | Size | Skill |
| --- | ------------ | ---------- | ---- | ----- |

## Risks

- Shops already taking deposits stop until the owner accepts. Only Michael's shop exists;
  the payments screen says so plainly.
- The migration must be applied before the code is published, or prepaid shops' booking
  pages fail. It fails loudly rather than skipping a deposit.
- A payment started before the release has no fee to return; the fee is saved on the
  booking and only returned when there is one.

## Alternatives considered and rejected

- Columns on `shops` for the acceptance: owners can update that row, and a new rate would
  overwrite the old record.
- New dependencies: none.

## Release steps

1. Michael compares the fee with his own Stripe pricing.
2. Merge, then apply migration 0019 **before** publishing (`docs/SETUP-BILLING.md`).
3. In the preview: accept the fee on a newly connected test shop and prepay with a test card.
   Stripe's sandbox should show an application fee. Then cancel as the shop: the refund
   ($50.00) is more than the shop received ($48.25), and must still go through.
4. Publish, then accept the fee on the live shop.

## Deviations

- Review: the refund wording now covers a client cancelling in time; the preview guard on
  accepting the fee has its own test; `/owners` and the Terms are tested for the rate.

- The database test first deleted `customer_b`, which the overlap race uses afterwards, so
  that race would have passed without testing anything. It now makes its own user.
- The hook moved to `src/hooks/` because lint allows only components in a component file.

## Proof

| Success criterion | Proved by                                                                                     |
| ----------------- | --------------------------------------------------------------------------------------------- |
| 1                 | `scripts/check.sh`                                                                            |
| 2                 | `processing-fee.test.ts`; `processing-fee.spec.ts` reads the call to the fake Stripe          |
| 3                 | `processing-fee.spec.ts`: books and connects without accepting                                |
| 4                 | `97_processing_fee.sql`                                                                       |
| 5                 | `processing-fee.spec.ts` (late payment); `customer.spec.ts` (cancellation, exact refund call) |
| 6                 | one constant; `processing-fee.test.ts`; `processing-fee.spec.ts` (screen, `/owners`, Terms)   |
