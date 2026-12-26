# Plan: a billing page owners can find

Branch: `billing-page` · From: intent.md (2026-12-26) · Approved by: Michael on 2026-12-26

## Choices to check

1. **The name changes, the address doesn't.** "Plans" becomes "Billing" at `/owner/subscribe`.
   Emails already sent keep working.
2. **Phones get the link in the account menu**, as "Shop billing" under "Owner dashboard". That
   menu is on every page. Customers see it too, as they do "Owner dashboard" today.
3. **Checkout is its own page,** `/owner/subscribe/checkout`, with the shop and plan in the address,
   so refreshing or going back works.
4. **After payment, the owner returns to Billing, not Feedback.** The page checks for the plan for
   up to a minute. If it still isn't there, it says not to pay again and links to Contact.
5. **The Payments tab gets a small "Your plan" box** that only shows the plan and links to Billing.

## Screens

| Screen        | What it shows                                                                  |
| ------------- | ------------------------------------------------------------------------------ |
| Billing       | The current plan with the auto-renew button, or the three plans to choose from |
| Checkout      | Shop, plan, price, renewal terms, card form, "Back to plans"                   |
| After payment | "Setting up your plan…", then the current plan                                 |
| Payments tab  | "Your plan": name, status, next charge or end date, "Manage billing"           |

## Files that change

- `docs/spec.md`: R12 (billing), the dashboard's description
- `src/routes/_authenticated/owner_.subscribe.tsx`: name, the shop in the address, after payment
- `src/routes/_authenticated/owner_.subscribe_.checkout.tsx` (new): the checkout page.
  `src/routeTree.gen.ts` is regenerated
- `src/components/analytics-upgrade-panel.tsx`: plan buttons link to checkout; the terms and card
  form move out
- `src/components/plan-checkout.tsx` (new): the terms and card form, moved as they are
- `src/lib/plan-summary.ts` (new, with a test): the plan's name, status and date line, used by the
  billing card and the Payments tab
- `src/components/subscription-status-card.tsx`, `src/components/payments-panel.tsx`
- `src/components/account-nav.tsx` and the five owner pages' menus: `owner.tsx`,
  `owner_.analytics.tsx`, `owner_.feedback.tsx`, `owner_.contact.tsx`, `owner_.support.tsx`
- `src/lib/return-url.ts` and its test: checkout and Stripe's portal return to Billing
- `e2e/full/owner.spec.ts`, `e2e/full/phone-layout.spec.ts`, `e2e/full/billing.spec.ts` (new)

## Places that read or change these records (R2)

This change writes no records and leaves the server's checks alone. The plan is read through
`getBillingStatus` by `analytics-upgrade-panel.tsx` and `shop-plan-gate.tsx`, and now by the
Payments tab, all with the same cache key. The plan picker also appears on an offline shop's
dashboard, Analytics and Feedback, so all three lead to the new checkout page.

`subscriptions` is written only by the webhook and `cancelSubscription`. `createCheckoutSession`
already refuses a shop that isn't the caller's, has a plan, or has lifetime access.

## Order of work

### Phase 1: find it — done

1. Update the spec.
2. Rename to Billing, and add the menu links and the account menu link.
3. The "Your plan" box on the Payments tab.

### Phase 2: pay on its own page — done

1. The checkout page, with the shop and plan checked from the address. A missing or unknown plan,
   or a shop that isn't the owner's, goes back to Billing.
2. Plan buttons link to it from every place the picker appears.

### Phase 3: after payment — done; the hand test in the preview is to do

1. Return to Billing for the shop that was paid for, and wait for the plan.
2. The message when it takes too long.
3. Screenshots, phone checks, and the hand test in the preview.

### Phase 4: no double payment — done (added and approved 2026-12-26)

1. Before each checkout, the server closes the shop's open checkouts in Stripe, then looks for a
   plan there (`src/lib/plan-checkout-guard.ts`, new, with a test). It matches on the shop,
   because one Stripe customer can own several.
2. A second attempt goes to Billing, which says the plan has already started.
3. Each checkout has a key naming the one it replaces, so two started at once are one in Stripe.
4. If checkout can't start, the page says why instead of staying blank.

## Risks

- **Paying twice** while Stripe's message is on its way: the plans stay hidden while waiting.
  The server also asks Stripe before every checkout (Phase 4). Two checkouts opened at the same
  instant share a repeat-protection key, so Stripe makes only one.
- **A wrong live signing secret** would still leave a paid plan locked. This change only makes that
  visible. Check the secret before the first client pays.
- **The wrong shop is paid for** when an owner has several: the shop is in the address, and a test
  uses the second of two shops.
- **Terms separated from payment:** they move together in one component, and the existing test for
  the terms stays.

## Alternatives considered and rejected

- Scrolling to the card form automatically: smaller, but the other plans stay on screen and going
  back doesn't work.
- A pop-up for the card form: cramped on a phone, and a refresh loses it.
- Moving billing into the Payments tab: that tab is locked when a shop is offline, which is when
  an owner most needs to pay.
- New dependencies: none.

## Proof

| Success criterion | Proved by                                                                                          |
| ----------------- | -------------------------------------------------------------------------------------------------- |
| 1                 | `scripts/check.sh`                                                                                 |
| 2                 | `billing.spec.ts`: all five pages, at computer and phone width                                     |
| 3                 | `owner.spec.ts`, `billing.spec.ts`                                                                 |
| 4                 | `billing.spec.ts`: an owner with two shops                                                         |
| 5                 | `billing.spec.ts`: Stripe's message on time, late and never; `return-url.test.ts`                  |
| 6                 | `plan-summary.test.ts` for each state, `billing.spec.ts` for the box                               |
| 7                 | `plan-checkout-guard.test.ts`; `billing.spec.ts`: started again, paid and left, Stripe unreachable |
| 8                 | `billing.spec.ts`: calls `createCheckoutSession` as another owner (R1)                             |
| 9                 | `phone-layout.spec.ts`, screenshots                                                                |
| 10                | By hand in the preview                                                                             |

## Deviations log

| Date       | What changed from the plan                                                                                                               | Why                                                                                                    |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| 2026-12-26 | The "Your plan" box is its own file, `src/components/your-plan.tsx`                                                                      | `payments-panel.tsx` is already long, and the box shares nothing with it                               |
| 2026-12-26 | `shop-plan-gate.tsx` and `src/lib/stripe.ts` change too                                                                                  | The free-window rule and the price lookup are now shared, not copied                                   |
| 2026-12-26 | The waiting message is its own file, `src/components/plan-after-payment.tsx`                                                             | It has its own timer and checks, and shows only after payment                                          |
| 2026-12-26 | Fixed an older bug: after auto-renew was turned off and the plan ended, Billing kept showing the old plan and no way to choose a new one | Found in review. The new "Your plan" box would have repeated it                                        |
| 2026-12-26 | `.pre-commit-config.yaml`: `--no-warn-ignored` on the ESLint hook                                                                        | The hook failed on the generated `routeTree.gen.ts`, which ESLint already ignores. Approved by Michael |

## Review decisions

- 2026-12-26, Codex (`--uncommitted`): no findings. Claude found the ended-plan bug above, which Codex didn't report, and fixed it.
- 2026-12-26, Codex on Phase 4: two checkouts started at the same moment could both be paid. Agreed and fixed with the repeat-protection key.
- 2026-12-26, Codex on the key: when two tabs replace the same open checkout, the slower one showed an error. Agreed and fixed: a checkout the other tab already closed counts as closed.
- 2026-12-26, Codex: only the 100 newest checkouts of a customer are looked at, so an older open one could be missed. Not changed. Each new checkout closes the shop's previous one, and Stripe expires them within 24 hours, so it would take over 100 checkouts for the same owner's other shops in one day.
