# Billing: paid-only shops

## Plans

There is no free plan. One price, with everything included: $120 a month or
$1,000 a year for each barber taking bookings, with a minimum of one. The free
trial is 30 days from signup. Booth renters have their own shop and plan.

Included: public shop page and booking link, services, hours, provider calendar,
bookings, post-visit surveys, AI feedback analysis and business analytics.

One subscription per shop. Two database checks gate access:

- `shop_is_live(shop_id)` (drizzle `0007_paid_only_shops`): whether the public
  page, listings, sitemap and booking tool are on. Live means a comp grant, a
  `trialing` or `active` subscription, a `canceled` one still inside its paid
  term, a `past_due` one up to 30 days past its term end, or `shops.free_until`
  in the future. The `bookings_require_live_shop` trigger rejects new bookings
  for any other shop, whatever inserts them. It counts sandbox and live
  subscriptions alike because the database cannot see the deployment's mode.
  Test shops stay live by this rule, but the server hides them on the live site
  (see "Test mode in the preview").
- `shop_has_active_analytics(shop_id, env)`: the same subscription rule for the
  request's payments mode. Surveys, Feedback Intelligence and analytics use it.

`shops.free_until` is set once, 30 days after migration 0007 runs, for every
shop that existed then. Owners cannot change it (`shops_protect_plan_columns`).
Subscribing inside that window starts billing one day after it ends (or after the shop's own trial, if that ends later), and never
less than 49 hours after checkout (`checkoutTrialEnd`; Stripe's minimum is 48).

The one-time notice to those owners is the `plan-change-notice` email, sent by
`POST /api/public/jobs/plan-notices` with the job secret (the same header the
other jobs use). It is not scheduled. Call it once after migration 0007 is live,
and again while the response says `"remaining": true` (25 shops per call). Each
shop is emailed at most once; shops already on a plan are skipped.

In the Stripe Dashboard → Billing → Subscriptions and emails, set "If all
retries for a payment fail" to **cancel the subscription**. Left as "unpaid" or
"past due", the shop would go offline only after the 30-day cap.

## When the team changes

`src/lib/plan-barbers.server.ts` sets the plan's quantity in Stripe to the number of
barbers taking bookings: after each team change, when Stripe confirms a plan, when a
barber deletes their account, and daily in the `shop-lifecycle` job (its reply counts
plans `checked`, `corrected` and `failed`). Changing the quantity in Stripe by hand
doesn't last. More barbers on a yearly plan are invoiced at once; every other change
is prorated on the next bill.

## When a term ends (shop lifecycle)

The daily `shop-lifecycle` job (drizzle `0008_shop_lifecycle`, 08:15 UTC)
carries out section 5 of the Cancellation Policy for shops whose plan lapsed:

1. The shop is offline as soon as `shop_is_live()` turns false. The job then
   records `offline_since` and emails the owner (`shop-offline-notice`) with the
   deletion date, 30 days later.
2. 7 days before that date it sends a reminder.
3. On that date it deletes the shop, its rows and its photos
   (`deleteShopPermanently`), after re-checking the shop is still offline.
4. If the owner chooses a plan first, the shop is live again at once and the
   job clears the offline markers on its next run.

Shops that never started a trial are left alone. A shop is never deleted
before its owner was emailed. Deletion runs only when `SHOP_DELETION_ENABLED=true`;
until then the job counts it as `deletion_held` and logs the shop id. Turn it
on after the flow has been tested in the preview.

## Lifetime complimentary access (comp codes)

Some shops get paid features free forever — no subscription, no expiry, no
provider limit.

- `public.comp_codes` — the codes you hand out (`code`, `note`,
  `max_redemptions`, `redeemed_count`, `expires_at`, `is_active`). Not readable
  or writable from the client at all; RLS is on with no policies.
- `public.comp_grants` — one row per shop that has lifetime access. Owners can
  read their own row; only server code writes it.
- `shop_has_active_analytics()` returns true whenever a `comp_grants` row
  exists, so comp access works in test and live mode and every gated surface
  (Feedback Intelligence, Analytics, surveys) honours it automatically.
- `redeem_comp_code(shop_id, code, user_id)` is a security-definer function
  granted only to `service_role`; `redeemCompCode` in
  `src/lib/billing.functions.ts` calls it after verifying shop ownership.
- Owners redeem in the "Have a comp code?" field on `/owner/subscribe` and in
  the upgrade panel.

To create a code, ask for one and it gets inserted:

```sql
INSERT INTO public.comp_codes (code, note, max_redemptions, expires_at)
VALUES ('FOUNDER-7QK2M9', 'Beta partner', 1, NULL);
```

Revoke access by deleting the shop's `comp_grants` row.

## How it is wired

- Products/prices live in the built-in payments catalog with stable ids
  `analytics_monthly` / `analytics_yearly`, tax code `txcd_10103001` (SaaS). Both
  charge per unit, and checkout sends the number of barbers as the quantity. The
  old `analytics_team_*` and `analytics_enterprise_*` prices are no longer used.
- `src/lib/pricing.ts` — the price, who counts and the total. Its amounts must
  match Stripe's.
- `src/routes/_authenticated/owner_.subscribe.tsx` — `/owner/subscribe`, the
  subscription screen shown right after owner onboarding and from the
  dashboard "Plans" link.
- `src/lib/stripe.server.ts` — server-only client routed through the Lovable
  connector gateway, plus webhook signature verification. No provider secret
  keys live in this project.
- `src/lib/billing.functions.ts` — `getBillingStatus`, `createCheckoutSession`
  (embedded checkout, 30-day trial anchored to the shop signup date, end-to-end tax/compliance handling enabled),
  `createPortalSession`. All owner-verified through RLS before any provider call.
  Stripe `return_url`, `success_url`, and Connect `refresh_url` values are built
  on the server from `APP_URL` (plus optional `APP_URL_ALLOWLIST` for preview
  origins). Clients may send a relative path such as `/owner/feedback`; absolute
  URLs to other sites are rejected.
- `src/routes/api/public/payments/webhook.ts` — signature-verified receiver at
  `/api/public/payments/webhook?env=sandbox|live`. Events are claimed in
  `public.stripe_webhook_events` before any booking or subscription mutation.
  Stripe gets **2xx** for successful or already-completed deliveries, **400**
  for a bad signature or malformed payload, and **5xx** when the database
  fails so Stripe retries. Booking Checkout is marked paid only when
  `payment_status` is `paid` (or `async_payment_succeeded` arrives), and only
  if booking id, shop id, session id, environment, amount, and currency match.
- `src/components/analytics-upgrade-panel.tsx` — the price for the
  shop's team, monthly/annual toggle, and Manage billing.

## Test vs live

Set `PAYMENTS_ENV=sandbox` or `PAYMENTS_ENV=live` on the host. The process
will not start until that value is set and the matching Stripe connection id,
webhook secret, and `LOVABLE_API_KEY` are present. A live key sitting in the
environment does **not** switch the deployment to live.

Also set `VITE_PAYMENTS_ENV` to the same value (required when
`VITE_PAYMENTS_CLIENT_TOKEN` is not a `pk_test_` / `pk_live_` key). Point
Stripe's live account at `/api/public/payments/webhook?env=live` and its
sandbox account at `/api/public/payments/webhook?env=sandbox`. A live
deployment takes both; a sandbox deployment refuses live events.

`subscriptions.environment` still separates test and live rows. The database
gate `shop_has_active_analytics(shop_id, env)` is called with the request's
mode (below). Surveys (`pending_survey_targets`) only ever consider live
subscriptions.

Accounts with the `admin` role can confirm the mode at `/owner/diagnostics`; shop
owners without it can't see it. Its "Address the server
sees" row must not be `localhost` on the live site: only a `localhost` request
has its address taken from the `x-forwarded-host` header (the Lovable sandbox,
where the preview runs).

## Test mode in the preview

The Lovable preview has two addresses, and only these use test mode
(`src/lib/payments-mode.ts`):

- `preview--cheerful-code-cottage.lovable.app`
- `id-preview--cb8ddcf9-1e7f-46aa-9db6-91cb52002384.lovable.app`, which Lovable's
  own preview link opens

Every other address
uses `PAYMENTS_ENV`, so thestandingchair.com can't charge in test mode.

- **Test shops.** A shop created in the preview is a test shop
  (`shops.is_test`, drizzle `0017`). Only the server sets it; owners can't
  change it. Test shops are never listed or in the sitemap, and their page and
  booking open only in the preview. The database refuses a `live` subscription
  or payment for a test shop.
- **The other kind is refused.** In the preview, checkout, subscription
  changes, payouts, prepayment, bookings and booking changes and cancellations for a real shop are refused with a message
  pointing to thestandingchair.com. On the live site the same actions are
  refused for a test shop.
- **Webhook.** Each event is verified with its own mode's secret. A sandbox
  event applies only to test shops and a live event only to real shops; any
  other event is recorded as ignored and Stripe gets 200.
- **Refunds and cancellations** use the mode the payment was made in
  (`bookings.payment_environment`, `subscriptions.environment`).

Settings (names only; never paste a secret into chat). They go in Lovable's secrets,
except where noted:

- `STRIPE_SANDBOX_API_KEY` and `PAYMENTS_SANDBOX_WEBHOOK_SECRET`, next to the
  live ones.
- `VITE_PAYMENTS_SANDBOX_CLIENT_TOKEN`: the sandbox publishable key
  (`pk_test_…`). This one goes in the committed `.env.production`, not in Lovable's
  secrets: Lovable builds both the preview and the live site from that file.
  Publishable keys are safe in the browser. Don't add it to `.env.development`.
- `APP_URL_ALLOWLIST` includes both preview addresses, each with `https://` and
  separated by a comma, so Stripe returns there after checkout.
- A Stripe sandbox webhook endpoint whose signing secret is the one in
  `PAYMENTS_SANDBOX_WEBHOOK_SECRET`. Events must reach the live site, at
  `https://thestandingchair.com/api/public/payments/webhook?env=sandbox`: the
  preview needs a Lovable sign-in, so Stripe can't reach it. Connecting Stripe in
  Lovable made its own endpoints, and a test plan unlocked on 2026-12-23 with the
  secret as it was, so leave the secret alone and don't add another endpoint. If a
  test plan doesn't unlock, open Stripe's sandbox, Developers, Webhooks, and see
  which endpoint's deliveries succeed before changing anything.
- `PAYMENTS_ENV` stays `live`. So does `VITE_PAYMENTS_ENV`, which is also set in
  `.env.production`.

If a test setting is missing, the preview refuses payments and names the
missing setting; it never falls back to live.

Test shops never count in the admin sign-up registry (`/admin/owners`).

Release migration 0017 (`shops.is_test`) before the code that reads it: apply
it in Lovable Cloud and check the column exists before merging, because the
preview runs `main` as soon as it changes. Test in its own tab at one of
the two addresses above, not the editor's preview pane, whose address may differ
and would be live. Before testing, check that the page shows the latest change: a
preview address can still serve an older build.

## Testing in the preview

0. Open a preview address and sign up as a new owner, so the shop is a test
   shop. A shop made on thestandingchair.com can't pay in the preview.
1. Owner opens Feedback Intelligence → plan comparison renders (no data leaves the server).
2. Choose Monthly or Annual → Start free trial → tick the terms box → pay with test card
   `4242 4242 4242 4242`.
3. The webhook writes a `trialing` row and the dashboard unlocks.
4. Manage billing opens the customer portal (update card, switch plan, cancel).
5. Switch Auto-renew off on Billing or the Payments tab → everything stays on until the period end. Then the
   shop page, listings and booking tool go offline, surveys stop, and the owner
   dashboard shows only the plan picker.

## Going live

Complete the go-live steps in the Payments tab, then set `PAYMENTS_ENV=live`
and `VITE_PAYMENTS_ENV=live` with the live connection id and live webhook
secret. Do not rely on `STRIPE_LIVE_API_KEY` existing as the switch.

## Stripe Connect, for shop payouts

Turn Connect on in the sandbox and in the live account; each has its own setup.

1. In Stripe, open Connect and choose **Marketplace**: the platform collects payments and
   pays shops. "Platform" means shops charge clients themselves, which this app doesn't do.
2. Your platform covers losses and negative balances (not Stripe's Managed Risk), and shops
   sign up on Stripe's hosted pages.
3. "Express" may not be offered as a choice. The app asks for the Express Dashboard itself,
   through Stripe's Accounts v2.

A shop's payout status updates when the owner comes back from Stripe's sign-up pages or
clicks Refresh status. Stripe sends later changes (`account.updated`) only to an endpoint
that listens to **Connected accounts**, and that endpoint has its own signing secret. The
app holds one webhook secret per mode, so don't add that endpoint yet: its events would be
refused. Never replace the existing secret with it, or plans stop unlocking.

## Processing fee on payments to shops

Stripe bills its processing fee on booking payments to your account. The app takes
the same amount, 2.9% + 30¢, out of the shop's payout (spec R29).

1. In Stripe, open a live booking payment and compare its fee with 2.9% + 30¢. If your
   pricing differs, change `PROCESSING_FEE` in `src/lib/processing-fee.ts` and update
   `POLICIES_LAST_UPDATED`. After a rise, every owner must accept again.
2. Before publishing, apply migration `0019_processing_fee.sql`. Without it, booking
   pages of shops with prepayment on fail, no booking payment is confirmed, payouts can't
   be connected, and deleting a shop stops halfway. Applying it early is safe. To check, this should return 0 rows, not an
   error: `SELECT * FROM processing_fee_acceptances LIMIT 0;`
3. In the preview, before publishing, on a newly connected test shop: prepay with a test
   card, cancel as the shop, and check that the client is refunded in full. The refund is
   larger than what the shop received, and only real Stripe shows whether it accepts that.
4. After publishing, open Payments in the owner dashboard and accept the fee. Until an
   owner does, their clients book without paying online.

Stripe may bill you separately for connected accounts and payouts, and takes disputed
payments from your account. The fee doesn't cover either.

## Policies and renewal notices

The Terms (`/terms`), Privacy Policy (`/privacy`) and Cancellation Policy
(`/cancellation`) share their facts through `src/lib/legal.ts`: company name,
governing state, contact email, mailing address, and the 30-day deletion wait.
Change a value there and update `POLICIES_LAST_UPDATED`. Checkout shows
`renewalDisclosure()` above the payment form, as auto-renewal laws require, and the
owner ticks a box to agree before the form appears. For a payment dispute, the
version they agreed to is `terms_version` in the metadata of the checkout and the
subscription in Stripe; the checkout's creation time is when.

The Cancellation Policy promises an email before a trial ends and when a renewal
payment fails. Turn both on in the Stripe Dashboard under Billing → Subscriptions
and emails (trial ending reminders, upcoming renewal reminders for annual plans,
failed payment emails).
