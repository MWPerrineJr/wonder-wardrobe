# Plan: notice when Stripe restricts a shop

Branch: `payout-status-updates` · From: intent.md (2026-12-24) · Approved by: not yet

## Approach

Stripe sends `account.updated` only to an endpoint that listens to **Connected accounts**, and
each endpoint has its own signing secret. The app already handles the message
(`syncPayoutAccount`), but has room for one secret per mode. So: add an optional second secret
per mode, and accept a message signed with either one.

## Files that change

- `src/lib/stripe.server.ts` + a test: `verifyWebhook` tries both secrets
- `src/lib/payments-webhook.server.test.ts`: restricted, then restored
- `src/components/payments-panel.tsx`: "Stripe needs more information"
- `e2e/full/processing-fee.spec.ts`: a restricted shop's client books without prepaying
- `docs/spec.md` (R14), `docs/SETUP-BILLING.md`: replaces "don't add that endpoint yet"
- `.env.example`: two placeholders, added by Michael (Claude can't open `.env` files)

## Places that read or change these records (R2)

`shop_payout_accounts`: `payouts.functions.ts`, `online-payments.server.ts`,
`payments-webhook.server.ts`, `shop-deletion.server.ts`.

## Order of work

1. After the refund test: record what Stripe reports for a v2 shop, and settle the open
   questions — to do
2. Second secret, test first — to do
3. Restricted and restored, from the message to the booking page — to do
4. The Payments tab message, spec and setup guide — to do

## Release steps

1. Merge and publish. Nothing changes until the new secrets exist.
2. Sandbox: add an endpoint for Connected accounts with only `account.updated`, at the same
   address with `?env=sandbox`. Put its secret in `PAYMENTS_SANDBOX_CONNECT_WEBHOOK_SECRET`.
3. Check criterion 6, then do the same in the live account with
   `PAYMENTS_LIVE_CONNECT_WEBHOOK_SECRET`.

## Risks

- Mixing up the two secrets would stop plans from unlocking. The new ones have their own
  names, and the existing ones are never changed.

## Alternatives considered and rejected

- Asking Stripe on a schedule: slower to notice, and a call per shop each time. Stripe
  recommends webhooks.
- Asking Stripe on every booking: slows each booking, and Stripe being down would block them.
- New dependencies: none.

## Proof

| Success criterion | Proved by                                                 |
| ----------------- | --------------------------------------------------------- |
| 1                 | `scripts/check.sh`                                        |
| 2, 3              | a `verifyWebhook` test; `payments-webhook.server.test.ts` |
| 4                 | `processing-fee.spec.ts`                                  |
| 5                 | `processing-fee.spec.ts`                                  |
| 6                 | by hand in the preview                                    |

## Deviations log

| Date | What changed from the plan | Why |
| ---- | -------------------------- | --- |
