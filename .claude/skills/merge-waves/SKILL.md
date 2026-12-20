---
name: merge-waves
description: "How to merge builder work one builder at a time with orchestrate.py --finish, handle refused merges and failed quick checks, and get the next wave up to date. Use after every builder in a wave has reported."
---

# Merge a wave

## Before merging

1. Show the person each report: Done, Tests, Deviations, Needs from others.
2. Any **Needs from others**, failed test or missing step: stop and ask. Options:
   change the Work packages table and re-run that package, or handle it yourself
   after the merge (and log it in plan.md's Deviations log).
3. Ask: "Merge <builders> into <branch>?" Wait for a clear yes.

## Merge, one builder at a time

```bash
uv run python scripts/orchestrate.py --finish <builder> --started <started>
```

`<started>` is the value `--prepare` printed for that builder. Do the next one
only after this one succeeded.

`--finish` commits the builder's work on its own branch, refuses the merge if
any file outside the package changed, merges into the change branch, removes the
worktree and runs the quick check.

## When it refuses or fails

- **"Not merged: ... changed files outside its package"**: don't force it and
  don't widen the package to fit. Show the stray files. Either the table was
  wrong (fix it with the person's yes, re-run the package) or the builder
  overstepped (discard the stray change).
- **Merge conflict**: two packages owned the same file, so the table was wrong.
  Stop and show the person.
- **Quick check fails after the merge**: stop and show the output. Don't start
  the next wave on a red branch.

## Next wave

Run `--prepare` for the next wave only after the last merge's quick check
passed. New worktrees start from the latest commit, so they see the merged work.
