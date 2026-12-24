# Plan: connect payouts with Stripe's Accounts v2

Branch: `connect-accounts-v2` · From: intent.md (2026-12-24) · Approved by: Michael on 2026-12-24

## Files that change

- `src/lib/payout-account.ts` (new) + test: the request sent to Stripe
- `src/lib/payouts.functions.ts`: creates the account with it
- `e2e/full/fake-stripe.mjs`: answers Accounts v2 and refuses the old request
- `e2e/full/processing-fee.spec.ts`: one account, reused; a failed lookup; no email
- `e2e/full/helpers.ts`, `playwright.full.config.ts`: let a test make one local request fail
- `CLAUDE.md`: review, by Claude and by Codex, before every push and merge (Michael's rule)
- `docs/spec.md` (R14, Testing), `docs/SETUP-BILLING.md`

## Places that read or change these records (R2)

`shop_payout_accounts`: `payouts.functions.ts` (create, refresh, dashboard link),
`online-payments.server.ts` (may the shop take payments), `payments-webhook.server.ts`
(`account.updated`), `shop-deletion.server.ts`. Only the create call changes.

## Order of work

1. Tests, seen failing on the old code — done
2. The new request — done
3. Spec and setup guide — done
4. Review fixes: a failed lookup stops, tests through the server function — done
5. Preview test (after the merge, before publishing) — to do

## Risks

Only real Stripe can settle these, so step 5 checks them:

- Lovable's gateway may not pass `/v2` requests on.
- The sign-up and dashboard links still use v1. Stripe says v1 endpoints take v2 account
  ids, but doesn't name these two.
- "Ready to accept payments" comes from `charges_enabled` in Stripe's v1 answer. Check it
  turns on for a v2 account, and that a booking payment then works, because that also needs
  the transfers capability to be active.

## Follow-ups, not in this change

- `account.updated` probably doesn't reach the app: it needs a Connected accounts endpoint,
  whose signing secret the app has no place for (the endpoints Lovable made weren't checked).
  If so, when Stripe later restricts a shop, the app finds out only on a status refresh.
- Two connect requests at the same moment can create two Stripe accounts; the last one saved
  is kept. Older than this change.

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
| 3                 | `payout-account.test.ts`; `processing-fee.spec.ts` |
| 4                 | `processing-fee.spec.ts` (twice; failed lookup)    |
| 5                 | By hand in the preview                             |

## Review decisions

- **Codex, round 1: move the "ready" check to v2 capability status before merging.** Not done
  now. Stripe's documentation says its v1 endpoints return a v2 account in the v1 format, which
  is what the app reads, and Codex said it couldn't check the documentation. If the status
  never turns on, clients book without prepaying, so no money goes astray. Step 5 settles it
  before publishing. In round 2 Codex agreed.
- **Codex, round 1: two connect requests at once can create two accounts.** Agreed, but rare
  and older than this change, so it's a follow-up.

## Deviations log

| Date       | What changed from the plan                    | Why                                                                 |
| ---------- | --------------------------------------------- | ------------------------------------------------------------------- |
| 2026-12-24 | A failed account lookup now stops the request | Two reviews (Claude, Codex) found it could replace a shop's account |
