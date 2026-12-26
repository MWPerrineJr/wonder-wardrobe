# Status

How to run the project and what's done live in `sessions.md` (kept on the
person's machine, out of git). This file holds what every session and reviewer
needs to see.

## Seen once

Mistakes that have happened once (IMPROVE.md loop 1). A second time makes it a
rule in CLAUDE.md or REVIEW.md, or better, a check.

- zod-4-upgrade: a deviations-log reason was written before it was checked.
  Grep for the claim before writing why something was done.
- zod-4-upgrade: `booking-payments.spec.ts:171` timed out once in `signInAt`
  waiting for `/provider`, and passed on every rerun. If it happens again,
  look at how `signInAt` waits.
- zod-4-upgrade: shell traps. macOS `sed -E` has no `\b` (use `perl -pi`); zsh
  doesn't word-split `$VAR` (use a shell function).
- zod-4-upgrade: the reviewer guessed that zod 3 also refused times without
  seconds, and was wrong. Run both library versions before changing the spec
  on a claim about how a library behaves.
- preview-test-payments: with `PAYMENTS_ENV` missing or wrong, creating a shop
  quietly made a real shop. A write that can't be undone refuses when a
  setting is wrong.
- preview-test-payments: the `localhost` header exception was only in the
  plan's deviations log. Every exception to a spec rule gets a sentence in
  `docs/spec.md`.
- preview-test-payments: the release steps didn't say "migration first". When
  code reads a new column, the release steps say so and give a query to check.
- preview-test-payments: CI failed once binding port 56422 on the runner. If it
  happens again, move the test database ports below 32768.
- preview-test-payments: the plan's file list went stale after functions were
  renamed. Fix the list in the same commit as the rename.
- connect-accounts-v2: a database read whose error is ignored looks the same as
  "nothing saved". Check the error before creating or overwriting anything.
- checkout-daily-totals: tests passed while the ticket was cut off on a phone. Look at
  screenshots of a new screen at phone size, and test that a dialog doesn't scroll sideways.
- checkout-daily-totals: checkout tests passed all day and failed on GitHub after midnight UTC,
  because the schedule used the device's date. Try a new screen that shows "today" on a device
  whose date differs from the shop's (`time-zone.spec.ts` shows how).
- checkout-daily-totals: `theme.smoke.spec.ts:61` timed out loading `/auth` once while the full
  suite, a build and a review ran at the same time, and passed on the rerun.
- connect-accounts-v2: setup advice for a Stripe webhook was nearly written
  before checking how Stripe signs each endpoint, and would have failed. Check
  how an outside service works before writing steps for it.
- booking-slot-check: Lovable's new `types.ts` dropped two functions, and that was noted as
  harmless because the app doesn't call them. A database trigger did. When a function leaves
  `types.ts`, search the migrations for it too: it's probably missing from the hosted database.
