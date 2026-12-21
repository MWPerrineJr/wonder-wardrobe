# Status

How to run the project and what's done live in `sessions.md` (kept on the
person's machine, out of git). This file holds what every session and reviewer
needs to see.

## Seen once

Mistakes that have happened once (IMPROVE.md loop 1). A second time makes it a
rule in CLAUDE.md or REVIEW.md, or better, a check.

- zod-4-upgrade: the R19 test rebuilt `updateService`'s schema instead of
  importing it. A test imports the schema the server uses.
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
