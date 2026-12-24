# Plan: one extra free day at checkout

Branch: `trial-extra-day` · From: intent.md · Approved by: Michael Perrine on 2026-12-23

## Files that change

- `src/lib/trial-events.ts`: checkout's trial end is one day later
- `src/lib/trial-events.test.ts`, `e2e/full/owner.spec.ts`: expect the extra day
- `src/components/shop-plan-gate.tsx`, `src/lib/email-templates/plan-change-notice.tsx`: wording
- `docs/spec.md` (R12), `docs/SETUP-BILLING.md`

## Order of work

1. Tests expect the extra day, and fail.
2. Add the day where checkout works out the trial end; update the docs.
3. Run `scripts/check.sh`.

## Deviations

- Review: the free-window banner and email named the day free time ends as the billing date,
  which is now a day early. Both say the owner won't be charged before it.

## Risks

- The billing card shows an end date one day later than 30 days after creation:
  accepted, it's in the owner's favour.
- A shop whose free time is over gets a day anyway: no, the end is checked
  before the day is added (tested).

## Alternatives considered and rejected

- `TRIAL_DAYS = 31`: every page and policy would say 31.
- One extra hour: see Decisions in intent.md.
- New dependencies: none.

## Proof

- Criterion 1: `scripts/check.sh`.
- Criterion 2: `e2e/full/owner.spec.ts`.
- Criterion 3: `trial-events.test.ts` ("leaves Stripe, which rounds down…").
- Criterion 4: a new shop in the Lovable preview.
