# Plan: connect payouts with Stripe's Accounts v2

Branch: `connect-accounts-v2` · From: intent.md (2026-12-24) · Approved by: Michael on 2026-12-24

## Files that change

- `src/lib/payout-account.ts` (new) + test: the request sent to Stripe
- `src/lib/payouts.functions.ts`: creates the account with it
- `e2e/full/fake-stripe.mjs`: answers Accounts v2 and refuses the old request
- `e2e/full/processing-fee.spec.ts`: one account, reused
- `docs/spec.md` (R14, Testing), `docs/SETUP-BILLING.md`

## Places that read or change these records (R2)

`shop_payout_accounts`: `payouts.functions.ts` (create, refresh, dashboard link),
`online-payments.server.ts` (may the shop take payments), `payments-webhook.server.ts`
(`account.updated`), `shop-deletion.server.ts`. Only the create call changes.

## Order of work

1. Tests, seen failing on the old code — done
2. The new request — done
3. Spec and setup guide — done
4. Preview test (after the merge, before publishing) — to do

## Risks

Only real Stripe can settle these, so step 4 checks them:

- Lovable's gateway may not pass `/v2` requests on.
- The sign-up and dashboard links still use v1. Stripe says v1 endpoints take v2 account
  ids, but doesn't name these two.
- `account.updated` may not arrive for every change. "Refresh status" reads Stripe directly.

## Alternatives considered and rejected

- v1 with `controller` settings: Stripe says new platforms may have to enable v1 first.
- Asking for transfers only: `charges_enabled` might then stay false, and the app would
  never offer online payment.
- New dependencies: none.

## Proof

| Success criterion | Proved by                                          |
| ----------------- | -------------------------------------------------- |
| 1                 | `scripts/check.sh`                                 |
| 2                 | `payout-account.test.ts`; `processing-fee.spec.ts` |
| 3                 | `payout-account.test.ts`                           |
| 4                 | `processing-fee.spec.ts` (connects twice)          |
| 5                 | By hand in the preview                             |

## Deviations log

| Date | What changed from the plan | Why |
| ---- | -------------------------- | --- |
