# Intent: test payments in the preview

Branch: `preview-test-payments` · Author: Michael Perrine (owner) · Date: 2026-12-21 · Status: accepted
Source: stakeholder request (the 2026-12-20 Stripe test couldn't run)

## Problem

The Stripe checks in `sessions.md` (trial checkout, auto-renew, prepayment and
refund, cancelling a subscription) can't be run before a release without real
money. The Lovable preview charges in live mode: in Lovable, `PAYMENTS_ENV` is
`live`, and the preview shares the published app's settings and database
(Lovable docs: "the preview and your published app share the same backend and
data"; drafts "can't use separate test values for secrets"). Stripe refuses
test cards in live mode, so on 2026-12-21 the test card `4242 4242 4242 4242`
was declined in the preview. The only other way today is to switch the whole
project to test mode, which also stops real payments on thestandingchair.com
while it's switched.

## Proposed outcome

The Lovable preview always charges in Stripe test mode: checkout shows Stripe's
test-mode badge and accepts Stripe's test cards. thestandingchair.com, and any
address the app doesn't recognise as the preview, keeps charging in live mode
exactly as today. Shops, subscriptions, bookings and payments made in test mode
are marked as test records: they never appear on the live site, never make a
shop live there and never count as real money.

## Current baseline

- The mode comes only from `PAYMENTS_ENV` (server) and `VITE_PAYMENTS_ENV` /
  `VITE_PAYMENTS_CLIENT_TOKEN` (browser bundle), one value per project
  (`src/lib/payments-env.ts`, `src/lib/stripe.ts`). A request for the other
  mode is refused ("This deployment charges in live mode").
- `shop_is_live()` (`drizzle/migrations/0007_paid_only_shops.sql`) counts a
  `sandbox` subscription the same as a `live` one. It's harmless today only
  because nothing can create a sandbox subscription while the project is live.
- After checkout, Stripe returns to an address built from `APP_URL`
  (`src/lib/return-url.ts`), so a payment made in the preview would come back
  to thestandingchair.com unless `APP_URL_ALLOWLIST` includes the preview.
- Subscriptions record their `environment`. Whether bookings, payments and
  refunds do is to be checked in Design.

## Affected users, data and systems

- Owners and customers on thestandingchair.com: nothing should change for them.
- The person running release checks in the Lovable preview.
- Code: `src/lib/payments-env.ts`, `src/lib/stripe.ts`, `src/lib/stripe.server.ts`,
  `src/lib/billing.functions.ts`, the payments webhook
  (`/api/public/payments/webhook?env=`), prepayment and refund code, and the
  public shop page, listings and sitemap.
- Database: `shop_is_live()`, `subscriptions`, and wherever bookings and
  payments are stored (shared by the preview and the live site).
- Lovable settings the person adds: the sandbox Stripe connection, the sandbox
  webhook secret and a `pk_test_` publishable key, next to the live ones.

## Constraints

- Live payments and the live site behave exactly as today. Anything the app
  can't positively identify as the preview is live mode.
- Test mode can never move real money or make a real shop live.
- One shared database (Lovable's design); no second Lovable or Supabase project.
- Secrets stay in Lovable's settings. Code and docs name them, never hold them;
  `.env.example` gets placeholders only.
- Only the server writes `bookings`, and every booking path still passes the
  database's `shop_is_live()` gate (AGENTS.md).
- Tests use the project's Stripe fakes, never real Stripe.
- No new dependencies unless the plan makes the case for one.

## Not in this change

- A separate staging database or a second Lovable project.
- Lovable drafts with their own backend (their secrets still use live values).
- An error message when checkout fails to start (a separate small fix).
- Moving the "Show clients what they get" demo panel off the subscribe page.
- The open question about card fees.

## Success criteria

1. `scripts/check.sh` passes.
2. A test proves the mode for each address:
   `preview--cheerful-code-cottage.lovable.app` gives `sandbox`;
   `thestandingchair.com`, `www.thestandingchair.com`,
   `cheerful-code-cottage.lovable.app`, look-alikes such as
   `preview--cheerful-code-cottage.lovable.app.example.com` and any unknown
   address give `live`. The browser and the server pick the same mode for the
   same address.
3. A test proves a shop whose only subscription is `sandbox` doesn't appear on
   the live site: it isn't listed, it isn't in the sitemap, and on a live-mode
   address its page doesn't show and a booking is refused.
4. A test proves a sandbox webhook event changes only test records, and a live
   event still changes live records as today.
5. The existing payment, billing and refund tests pass unchanged.
6. By hand, in the Lovable preview: Solo checkout shows the test-mode badge and
   `4242 4242 4242 4242` succeeds. On thestandingchair.com checkout shows no
   badge. The test shop doesn't appear on thestandingchair.com.

## Open questions

None. Answered on 2026-12-21; see Decisions.

## Decisions

<!-- Filled in when nobody could answer a question in time: the choice made, and why. -->

- 2026-12-21, Michael Perrine: the preview is
  `preview--cheerful-code-cottage.lovable.app` (it answers 401 without a
  Lovable login). The published addresses are `thestandingchair.com`;
  `www.thestandingchair.com` and `cheerful-code-cottage.lovable.app` both
  redirect to it. Only the exact preview address gets test mode.
- 2026-12-21, Michael Perrine: no separate test database. Records made in test
  mode stay in the shared database, marked as test records, and are kept off
  the live site (not listed, not in the sitemap, no page, no bookings, never
  counted as paid there). Why: Lovable gives the preview the live database and
  secrets; a second Supabase and Lovable project would be two projects to keep
  in step and pay for.
- 2026-12-21, Michael Perrine: anyone on the preview address gets test mode,
  including visitors through a shared preview link. Why: test mode can't move
  real money, and the app can't reliably tell a shared-link visitor from the
  owner.
