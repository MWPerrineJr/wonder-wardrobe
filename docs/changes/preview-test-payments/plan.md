# Plan: test payments in the preview

Branch: `preview-test-payments` · From: intent.md (b678dce) and spec.md (R27, R28, C9–C15, 2026-12-21) · Approved by: Michael Perrine on 2026-12-21

## Files that change

- `src/lib/payments-mode.ts` (new): the address rule (`PREVIEW_HOST`,
  `paymentsModeForHost`, `isTestRequest`). A plain module, so the browser, the
  server and the unit tests share it.
- `src/lib/payments-mode.test.ts` (new)
- `src/lib/payments-env.ts`, `payments-env.test.ts`: check one mode's settings
  (`requireModeSettings(mode)`), so the preview can use `sandbox` while
  `PAYMENTS_ENV` is `live`; `requirePaymentsEnvFor(requested, host)` compares with
  the request's mode, not `PAYMENTS_ENV`.
- `src/lib/payments-request.server.ts` (new): `currentPaymentsMode()` reads
  the host from `getRequest()`; `requireShopKind(shopId)` refuses the other kind
  of shop (R28); `isCurrentNewShopTest()` refuses a new shop when
  `PAYMENTS_ENV` is wrong.
- `src/lib/stripe.ts`: the mode from the page's own address
  (`window.location.hostname`; with no page, the deployment's own mode); the key from `VITE_PAYMENTS_SANDBOX_CLIENT_TOKEN`
  in `sandbox` on the preview, `VITE_PAYMENTS_CLIENT_TOKEN` otherwise.
- `src/lib/return-url.ts`, `return-url.test.ts`: a relative path resolves
  against the request's origin when it's allowed, else `APP_URL` (C12).
- Server functions that take a mode: `billing.functions.ts`,
  `payouts.functions.ts`, `feedback.functions.ts`, `analytics.functions.ts`,
  `analytics-insights.functions.ts`, `booking.functions.ts`,
  `walk-in.functions.ts`, `shops.functions.ts` (public shop page),
  `owner.functions.ts` (`createShop` sets `is_test`), `provider.functions.ts`
  and `account.functions.ts` (booking changes and cancellations),
  `admin.functions.ts` (the sign-up registry leaves out test shops).
- `src/lib/payments-webhook.server.ts`, `payments-webhook.server.test.ts`:
  both modes (R28).
- `src/lib/booking-cancellation.server.ts`, `shop-deletion.server.ts`: refund
  and cancel in the payment's own mode.
- `drizzle/migrations/0017_test_shops.sql` (new) and `meta/_journal.json`:
  `shops.is_test`, the triggers, `list_live_shops()`.
- `src/integrations/supabase/types.ts`: `shops.is_test`.
- `supabase/tests/45_test_shops.sql` (new)
- `e2e/full/test-shops.spec.ts` (new): a test shop's page doesn't open on a
  live address, and every payment and booking action refuses it there.
- `src/lib/payments-diagnostics.functions.ts`, `owner_.diagnostics.tsx`: the
  address the server sees (review finding 1).
- `docs/SETUP-BILLING.md`: the two modes, test shops, the settings.
- `.env.example`: placeholders for `VITE_PAYMENTS_SANDBOX_CLIENT_TOKEN` and
  `APP_URL_ALLOWLIST` (see Risks: this file can't be read here).
- `docs/spec.md`: already updated in Design (R3, R14, R27, R28, Fallbacks,
  Architecture, Testing).

## Order of work

Each phase ends with `scripts/check.sh --quick` green; phases 2 and 4 also run
the database or full browser tests. Every new test is seen failing for the
right reason first.

### Phase 1: the mode rule — done

1. `payments-mode.test.ts`: the preview gives `sandbox`; thestandingchair.com,
   `www.thestandingchair.com`, `cheerful-code-cottage.lovable.app`, look-alikes
   (`preview--cheerful-code-cottage.lovable.app.example.com`,
   `xpreview--cheerful-code-cottage.lovable.app`, a port, upper case, a
   trailing dot) and unknown addresses give `PAYMENTS_ENV`. Then
   `payments-mode.ts`.
2. `payments-env.test.ts`: with `PAYMENTS_ENV=live`, the preview's `sandbox`
   is allowed when the sandbox settings are there, and refused (never live)
   when they're missing. Then the change in `payments-env.ts`.
3. `payments-request.server.ts` and `stripe.ts`. The test banner follows the
   page's mode.

### Phase 2: the database — done

1. `supabase/tests/45_test_shops.sql`: owners can't set or change `is_test`;
   a test shop refuses a `live` subscription, a `live` booking payment and a
   `live` payout account; `list_live_shops()` leaves out a live test shop;
   real shops are unchanged.
2. `0017_test_shops.sql`: the column (default false), the guard trigger
   (only the service role sets it), the three refusal triggers, and
   `list_live_shops()` without test shops. `shop_is_live()` doesn't change.
   Journal entry, types.
3. `bun run test:db` and the migrations check.

### Phase 3: server rules — done

1. Unit tests for `assertShopKind` and `requirePaymentsEnv(requested, mode)`:
   a test request on a real shop and a live request on a test shop are
   refused with a plain message ("This is a real shop. Manage its payments on
   thestandingchair.com." / "This test shop only opens in the preview.").
2. Use them in each server function above. `createShop` sets `is_test` from
   `isTestRequest`. The public shop page and booking return "not found" for
   the other kind.
3. `return-url.test.ts`, then the request-origin change (C12).

### Phase 4: webhook and money paths — done

1. `payments-webhook.server.test.ts`: a `sandbox` event and a `live` event,
   each verified with its own secret, with `PAYMENTS_ENV=live`; an event in
   the other mode for a real shop is recorded and changes nothing; a mode
   whose settings are missing gets 503 as today.
2. The webhook change. Then refunds (`chargedEnv` uses the booking's own mode
   when its settings exist) and shop deletion (cancel each subscription in its
   own mode; a live one still needs the live settings, as today).
3. `e2e/full/test-shops.spec.ts`, then `scripts/check.sh`.

### Phase 5: docs and release check — in progress

1. `docs/SETUP-BILLING.md`, `.env.example`, `sessions.md`. — done (`sessions.md` locally: it is in `.git/info/exclude`)
2. Push; CI green. — done (PR #9)
3. Release, in this order (the person), because the code reads `shops.is_test`
   everywhere and the preview runs `main` as soon as it changes:
   1. Merge the migration-only pull request (0017 and its journal entry), ask
      Lovable to apply 0017, then run C0. Applying it first changes nothing
      for the code running now.
   2. Run C9 and C10.
   3. Merge PR #9.
   4. Run intent criterion 6 by hand, in its own tab at
      `https://preview--cheerful-code-cottage.lovable.app` (not the editor's
      preview pane, whose address may differ and would be live). Then check
      the new shop doesn't open on thestandingchair.com.
   5. Publish, then C10 step 6.

## Checks the person runs in Lovable

### C0: migration 0017 is applied (read-only, before merging PR #9)

Ask Lovable's chat to run this read-only and show the result:

```sql
-- Read-only: fails with "column does not exist" until 0017 is applied.
SELECT is_test FROM public.shops LIMIT 1;
```

Any result (even no rows) means the column exists. An error means don't merge.

### C9: real shops live only through a test subscription (read-only)

For the record: `shop_is_live()` doesn't change, so these shops stay live.
Paste into Lovable's chat and ask it to run it read-only:

```sql
-- Read-only: real shops that are live only because of a sandbox subscription.
SELECT s.id, s.slug, s.name, s.created_at
FROM public.shops s
WHERE public.shop_is_live(s.id)
  AND NOT (s.free_until IS NOT NULL AND s.free_until > now())
  AND NOT public.shop_has_active_analytics(s.id, 'live')
ORDER BY s.created_at;
```

`shop_has_active_analytics(id, 'live')` also counts comp grants, so a shop on
a comp code isn't listed. Any row is a shop on the live site that never paid
in live mode.

### C10: settings for test mode

In Lovable (names only; never paste a secret into chat):

1. Payments tab, Test: Stripe is connected.
2. Secrets: `STRIPE_SANDBOX_API_KEY` and `PAYMENTS_SANDBOX_WEBHOOK_SECRET` are
   set, next to the live ones. `PAYMENTS_ENV` and `VITE_PAYMENTS_ENV` stay
   `live`.
3. New: `VITE_PAYMENTS_SANDBOX_CLIENT_TOKEN` = the sandbox publishable key
   (`pk_test_…`, Stripe sandbox, Developers, API keys). Publishable keys are
   safe in the browser.
4. `APP_URL_ALLOWLIST` includes `https://preview--cheerful-code-cottage.lovable.app`.
5. Stripe sandbox, Developers, Webhooks: an enabled endpoint at
   `https://thestandingchair.com/api/public/payments/webhook?env=sandbox`.
   The live site takes sandbox events; the preview needs a Lovable sign-in, so
   Stripe can't reach it.
6. After publishing: `/owner/diagnostics` (admin) on thestandingchair.com
   still says live, with no issues, and "Address the server sees" isn't
   `localhost` (review finding 1).

## Work packages

Solo build: the phases depend on each other in order, and phases 3 and 4
touch the same server files.

| ID  | Owns (files) | Depends on | Size | Skill |
| --- | ------------ | ---------- | ---- | ----- |

## Risks

- **The live site starts charging in test mode.** Checked by the address
  tests (look-alikes included) and the rule that anything but the exact
  preview uses `PAYMENTS_ENV`.
- **A real shop's owner uses the preview.** Payment actions for a real shop
  are refused with a message pointing to thestandingchair.com; read-only
  pages (analytics, feedback) use test mode and may show the shop as not
  subscribed there. Checked by the unit tests in phase 3.
- **Server-rendered pages pick a different mode from the browser.** Both use
  `paymentsModeForHost` on the same host; checked by the unit tests and the
  full browser run.
- **Local tests and CI change behaviour.** They run with
  `PAYMENTS_ENV=sandbox` on `127.0.0.1`, so there are no test requests or test
  shops and `shop_is_live()` is unchanged. Checked by the existing database
  and browser tests passing unchanged.
- **The code reaches Lovable before migration 0017.** The code reads `shops.is_test` on every shop page, booking, sign-up, payment action and webhook event; without the column all of them fail, and merging alone breaks the preview. Checked at release: 0017 goes in first in its own pull request and the person runs C0 before merging PR #9 (review 2, finding 2).
- **`.env.example` can't be read here** (the settings deny reading `.env.*`).
  Decided at phase 5: the person added the two placeholders.

## Alternatives considered and rejected

- A separate test database (second Supabase and Lovable project): rejected by
  the person on 2026-12-21 (intent Decisions).
- Lovable's original design, the browser's key choosing the mode: rejected
  (C15); it let a test card make a real shop paid.
- Real shops counting only `live` subscriptions in `shop_is_live()`: rejected
  in Design (C9); it would break local tests and CI, which run in `sandbox`,
  and could take real shops offline.
- New dependencies: none.

## Proof

| Success criterion                              | Proved by                                                                                                                             |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| 1. `scripts/check.sh` passes                   | `scripts/check.sh`                                                                                                                    |
| 2. The mode for each address                   | `payments-mode.test.ts`, `payments-env.test.ts`                                                                                       |
| 3. A test shop doesn't appear on the live site | `supabase/tests/45_test_shops.sql` (listing, refusals), phase 3 unit tests (rules), `test-shops.spec.ts` (page, sitemap, each action) |
| 4. Webhook events change only their own kind   | `payments-webhook.server.test.ts`                                                                                                     |
| 5. Existing payment tests pass unchanged       | `scripts/check.sh` (no existing test edited)                                                                                          |
| 6. By hand in the preview                      | The person, after the C10 checks (phase 5)                                                                                            |

## Deviations log

| Date       | What changed from the plan                                                                                                                                                                                                                                                                                                                                                                                                                                     | Why                                                                                                                                                                                                                                                                                                                          |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-21 | `stripe.ts` reads `window.location.hostname` instead of using `createIsomorphicFn`.                                                                                                                                                                                                                                                                                                                                                                            | Every caller runs in the browser: signed-in pages are `ssr: false`. Outside a browser it keeps the deployment's own mode, as before.                                                                                                                                                                                         |
| 2026-12-21 | `payments-mode.ts` also has `publicHostOf` (the request's public host) and `clientTokenForMode` (which publishable key to load).                                                                                                                                                                                                                                                                                                                               | In Lovable's sandbox, where the preview runs, the request URL is `localhost` and the public host is in `x-forwarded-host`, which is trusted only then (as in `maps.functions.ts`). Both are plain functions, so the unit tests cover them.                                                                                   |
| 2026-12-21 | The new mode check is `requirePaymentsEnvFor(requested, host)`, with `missingModeSettings(mode)`; `requirePaymentsEnv(requested)` is unchanged. `payments-request.server.ts` has `currentRequestHost`, `currentPaymentsMode`, `isCurrentTestRequest` and `requireRequestPaymentsEnv`; `assertShopKind` comes in phase 3.                                                                                                                                       | Existing callers and tests keep working until phase 3 moves each server function over.                                                                                                                                                                                                                                       |
| 2026-12-21 | The database test is `supabase/tests/45_test_shops.sql`, not `60_test_shops.sql`.                                                                                                                                                                                                                                                                                                                                                                              | `60_account_deletion.sql` already uses 60; 45 runs it right after the paid-only shop tests it builds on.                                                                                                                                                                                                                     |
| 2026-12-21 | `stripe.server.ts` changes too: the Stripe client checks that its mode's settings exist (`requireModeSettings`), not that the mode is `PAYMENTS_ENV`. `verifyWebhook` keeps the old check until phase 4.                                                                                                                                                                                                                                                       | Otherwise the preview's sandbox client is refused on the live deployment. Every caller passes a mode it has checked: the request's, or a stored payment's (phase 4).                                                                                                                                                         |
| 2026-12-21 | The shop-kind check is `requireShopKind(shopId)`, called after the ownership check; the rule is `assertShopKind(isTestShop, testRequest)` / `shopKindError` in `payments-mode.ts`. Pages and booking use `shopShownHere`.                                                                                                                                                                                                                                      | Checking after ownership tells nothing about shops the caller can't see. The rule stays a plain function for the unit tests.                                                                                                                                                                                                 |
| 2026-12-21 | Test requests are worked out by `isTestRequestFor(host)`, which reads `PAYMENTS_ENV` alone; unset or wrong, no request is a test request.                                                                                                                                                                                                                                                                                                                      | Shop pages and sign-up must not fail when a payment key is missing, as they never did before.                                                                                                                                                                                                                                |
| 2026-12-21 | Return addresses use `publicOriginOf` (new, in `payments-mode.ts`) and `resolveAppReturnUrl(..., { requestOrigin })`.                                                                                                                                                                                                                                                                                                                                          | The same trust rule as `publicHostOf`; the result is still checked against `APP_URL` and `APP_URL_ALLOWLIST`.                                                                                                                                                                                                                |
| 2026-12-21 | Kind checks apply to checkout, cancel, the billing portal, every payout action, booking and walk-in sign-in. Read-only calls (billing status, payout account, feedback, analytics, insights, reports) check only the mode. `redeemCompCode` is unchanged.                                                                                                                                                                                                      | As in Risks: read-only pages show test mode on the preview. Comp codes don't depend on a payments mode.                                                                                                                                                                                                                      |
| 2026-12-21 | Feedback, analytics and insights take `environment` as optional (was `default("live")`); left out, it is the request's mode.                                                                                                                                                                                                                                                                                                                                   | Spec's Environment rule (Input validation).                                                                                                                                                                                                                                                                                  |
| 2026-12-21 | Only sandbox can differ from `PAYMENTS_ENV`: `acceptsPaymentsMode(mode, configured)` in `payments-mode.ts`, used by the webhook, refunds and shop deletion. A sandbox deployment still refuses a `live` event with 400.                                                                                                                                                                                                                                        | A sandbox deployment never touches live money, and the existing webhook test for a mismatched env passes unchanged.                                                                                                                                                                                                          |
| 2026-12-21 | A `live` event for a test shop is also recorded as ignored, not only a sandbox event for a real shop.                                                                                                                                                                                                                                                                                                                                                          | The database refuses a live subscription or payment for a test shop anyway; ignoring it stops Stripe retrying for days.                                                                                                                                                                                                      |
| 2026-12-21 | `handlePaymentsWebhook` takes the settings as a fifth parameter (default `process.env`); the missing-settings 503 applies to sandbox events on a live deployment. `account.updated` reads the payout account's shop before updating it.                                                                                                                                                                                                                        | The unit test needs to pass settings without touching `process.env`; the payout event needs a shop to check its kind.                                                                                                                                                                                                        |
| 2026-12-21 | Refunds and checkout closing use `storedPaymentMode` (new, in `payments-env.ts`). Shop deletion leaves a sandbox subscription in Stripe with a warning, as before, when the sandbox settings are missing.                                                                                                                                                                                                                                                      | A test subscription never charges real money, so missing test settings shouldn't block deleting a shop. `booking-cancellation.server.ts` and `shop-deletion.server.ts` use path aliases, so their rules are unit-tested through `storedPaymentMode` and `acceptsPaymentsMode`, and end to end by the existing browser tests. |
| 2026-12-21 | `test-shops.spec.ts` checks the page ("Shop not available", the page an offline shop gets) and the sitemap. The break check broke only `shopShownHere`; the sitemap and booking refusals are proved by `45_test_shops.sql` and the server checks.                                                                                                                                                                                                              | The page uses the route's not-found page; the listing rule lives in the database.                                                                                                                                                                                                                                            |
| 2026-12-21 | Phase 5: the person added the two `.env.example` placeholders (`VITE_PAYMENTS_SANDBOX_CLIENT_TOKEN`, `APP_URL_ALLOWLIST`). R28 in `spec.md` now also says a same-mode event applies only to real shops, other events are ignored, and a `sandbox` deployment refuses `live` events.                                                                                                                                                                            | The settings deny reading `.env.*`. The spec sentence matches the phase 4 webhook rule (deviations above), so spec and code agree by the merge.                                                                                                                                                                              |
| 2026-12-22 | Review fixes: `test-shops.spec.ts` calls each payment and booking server function for a test shop on a live address (seen failing with `cancelSubscription`'s and `createWalkInBooking`'s refusals removed). `newShopIsTest` makes shop creation refuse when `PAYMENTS_ENV` is unset or wrong. `/owner/diagnostics` shows the address the server sees. `stripe.ts` sends a missing page address through `paymentsModeForHost`. Spec R27, R28 and C11 reworded. | Reviewer findings 1 to 3 and the nits. The forwarded-host header stays trusted on `localhost` only, as the preview needs it; the person checks the diagnostics address after publishing.                                                                                                                                     |
| 2026-12-22 | Second review fixes: `setBookingStatus` and `cancelMyBooking` refuse the other kind of shop (a cancel from the preview could refund a real booking in live mode); the admin sign-up registry leaves out test shops; `createOwnerShop` decides `is_test` before writing anything; `45_test_shops.sql` covers an owner's insert. The release order is migration first (C0), in its own pull request.                                                             | Second review (Opus) findings 1 to 3 and nits. The new tests were seen failing with each check removed. Setting `is_test` true can only be seen in the preview, so criterion 6 now checks the new shop is hidden on thestandingchair.com.                                                                                    |
