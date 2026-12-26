# Plan: an auto-renew switch, and agreeing to the terms before paying

Branch: `auto-renew-and-terms` · From: intent.md (2026-12-26) · Approved by: Michael on 2026-12-26

## Files that change

- `docs/spec.md`: R12
- `src/components/auto-renew-switch.tsx` (new): the switch and its confirmation, shared by
  `subscription-status-card.tsx` (Billing) and `your-plan.tsx` (Payments tab)
- `src/components/plan-checkout.tsx`: the box; the card form waits for it
- `src/routes/_authenticated/owner_.subscribe_.checkout.tsx`: another plan or shop starts unticked
- `src/lib/billing.functions.ts`: checkout needs the agreement; auto-renew is saved by the server
- `src/routes/cancellation.tsx`: directions match the switch. The rules don't change, so the
  policies keep their date
- `e2e/full/`: `billing.spec.ts`, `owner.spec.ts`, `phone-layout.spec.ts`, `helpers.ts`

## Places that read or change these records (R2)

`subscriptions` is written by the webhook and `cancelSubscription`. Signed-in users may only read
it, so `cancelSubscription` must save with the server's own access, after its ownership check. It
updates only the row for the subscription it changed in Stripe.

Plan checkouts are created only in `createCheckoutSession`.

## Order of work

1. Spec, then the tests, seen to fail.
2. The agreement: server rule, then the box.
3. The save fix, then the switch in both places.
4. Screenshots, full check, reviews.

## Decisions

- **The agreement is stored in Stripe, not our database.** The version goes in the metadata of the
  checkout and subscription, and Stripe records when the checkout was made. It needs no migration,
  survives account deletion, and sits where payment disputes are answered.
- **The version is the policies' "last updated" date.** The page sends the one it showed, so a tab
  left open while the terms changed is refused.
- **The time isn't sent.** It would make two checkouts started together differ, and Stripe refuses
  a repeated key with different details.

## Risks

- **Our save fails after Stripe has changed:** it's logged, and Stripe's message corrects it.
- **The switch is flipped twice quickly:** it's disabled while saving.

## Alternatives considered and rejected

- Stripe's own terms checkbox: it can't show our wording, and needs a setting in Stripe's dashboard.
- A table of agreements: a migration to apply by hand, for the same facts.

## Proof

| Success criterion | Proved by                                                                        |
| ----------------- | -------------------------------------------------------------------------------- |
| 1                 | `scripts/check.sh`                                                               |
| 2, 4              | `billing.spec.ts`: the Payments tab, no plan, lifetime; `owner.spec.ts`: Billing |
| 3                 | `owner.spec.ts`: refreshes with no message from Stripe                           |
| 5, 7              | `billing.spec.ts`: ticking the box                                               |
| 6, 8              | `billing.spec.ts`: calls the server functions themselves (R1)                    |
| 9                 | `phone-layout.spec.ts`, screenshots                                              |

## Deviations log

| Date       | What changed from the plan                                | Why                                                                                       |
| ---------- | --------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| 2026-12-26 | "Manage billing" stays on the card when auto-renew is off | It used to disappear, along with the owner's card and invoices                            |
| 2026-12-26 | `docs/SETUP-BILLING.md` changes too                       | Its test steps name the old button, and it says where to find the agreement for a dispute |

## Review decisions

- 2026-12-26, Claude and Codex (`--uncommitted`): no findings.
- 2026-12-26, Codex (`--base origin/main`): if our save fails after Stripe has changed, the owner is still told it worked, and the switch can show the old setting. Not changed. The message is true, because Stripe decides whether to charge, and an error would suggest auto-renew is still on. If Stripe's message came first, it already saved the right setting; if it comes later, it corrects it. Switching it again does no harm. The failure is logged.
