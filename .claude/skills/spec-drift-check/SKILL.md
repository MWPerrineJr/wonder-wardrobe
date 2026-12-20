---
name: spec-drift-check
description: "Read-only comparison of the branch diff with spec.md, plan.md and intent.md: nothing missing, nothing extra, every deviation logged. Use for the Matches spec.md and plan.md and the Described by spec.md passes."
---

# Spec drift check (read-only)

## Inputs

- `git diff main...HEAD --stat`, then the hunks.
- `docs/spec.md` and `git diff main...HEAD -- docs/spec.md`.
- `docs/changes/<branch>/intent.md` (Success criteria, Not in this change) and
  `plan.md` (Files that change, Proof, Deviations log).

## Pass 1: does the code do what the documents say?

For each success criterion and each plan step:

| Item | Where it's built (path:line) | Where it's proven (test) | Status |

Status is one of: built and proven · built, not proven · not built. Anything not
built is Important only when the branch is put forward to merge or the plan has
no step for it.

## Pass 2: does the code do anything they don't say?

For each changed file, ask: which spec section or plan step covers this?

- File changed but not in Files that change: finding unless in the Deviations log.
- Behaviour the spec doesn't describe (new endpoint, column, flag, output,
  default): finding (Described by spec.md).
- Anything in intent.md's "Not in this change": Important.

## Pass 3: are the documents still true?

- `CLAUDE.md` commands and layout still accurate.
- `docs/STATUS.md` run steps still work as written (if touched).
- Deviations log covers every difference found in passes 1 and 2.

Report each finding with `path:line` and the spec / plan / intent line it
contradicts or that's missing.
