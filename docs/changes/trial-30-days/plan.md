# Plan: 30-day free trial

Branch: `trial-30-days` · From: intent.md · Approved by: Michael Perrine on 2026-12-23

## Files that change

- `src/lib/trial.ts`: `TRIAL_DAYS` 90 to 30
- `src/routes/owners.tsx`, `src/routes/_authenticated/owner_.subscribe.tsx`,
  `src/components/analytics-upgrade-panel.tsx`, `src/components/demo-tour.tsx`:
  wording reads `TRIAL_DAYS`
- `src/components/subscription-status-card.tsx`: "Free trial", no length
- `src/lib/legal.ts`: policies' "Last updated" date
- `src/lib/trial-events.ts`: the last hours of a trial (see Deviations log)
- `src/lib/billing.functions.ts`, `src/lib/owner.functions.ts`: comments only
- `src/lib/owner-signups.test.ts`, `src/lib/trial-events.test.ts`,
  `e2e/full/owner.spec.ts`, `e2e/full/helpers.ts`: expect 30 days
- `docs/spec.md` (R12), `docs/SETUP-BILLING.md`

## Order of work

### Phase 1: the trial length and its wording

1. Tests expect 30 days, and fail on 90.
2. Change the constant, the wording, the policy date and the docs.
3. Run `scripts/check.sh`.

### Release

Merge before publishing, then run one checkout in the preview with a new shop.

## Deviations log

- **Under 48 hours left (both reviews, approved by the owner 2026-12-23).** An
  owner checking out then was charged at once, before the date the app had told
  them. A 30-day trial also stopped covering shops in the free window. The trial
  is now stretched to 49 hours. The test that expected the immediate charge was
  replaced.
- **Plan page sentence.** Reworded, because "free for 30 days from the day you
  created your shop, so you have 19 left" was wrong for shops in the free window.
- **Left as they are:** the Zeely link's `zeely-90day-trial` tag (changing it
  splits the ad's tracking) and the 90-day dates on old admin registry rows.

## Risks

- A page still promises 90 days: checked by searching `src` and `docs`.
- An owner mid-setup loses free days: accepted, see Decisions in intent.md.

## Alternatives considered and rejected

- Keep 90 days for shops created before a cut-off date: two rules to explain,
  and no paying shops to protect.
- New dependencies: none.

## Proof

- Criterion 1: `scripts/check.sh`.
- Criterion 2: `trial-events.test.ts` (signup anchor) and `e2e/full/owner.spec.ts`
  (the trial end sent to Stripe).
- Criterion 3: `e2e/full/owner.spec.ts` (plan page) and
  `git grep -nE "90[- ]day|90 free|TRIAL_DAYS = 90" -- src docs/spec.md docs/SETUP-BILLING.md`,
  where only the analytics range and report window may remain.
- Criterion 4: a look at `subscription-status-card.tsx`; the end date is covered
  by `e2e/full/owner.spec.ts`.
