---
name: log-plan-deviations
description: "How to record where the build departed from plan.md or spec.md so the documents match the code by the merge. Use after each wave, and whenever a builder reports Deviations."
---

# Log plan deviations

Rule: plan.md and spec.md match the code by the merge. A deviation that isn't
written down is a bug in the documents.

## After each wave

1. Collect every builder's **Deviations** and **Needs from others**, plus
   anything you did yourself that the plan didn't say.
2. For each, decide where it belongs:
   - **How** it was built changed (different file, order, approach): plan.md
     Deviations log.
   - **What** the project does changed (behaviour, inputs, outputs, a metric):
     spec.md too, and tell the person. A behaviour change may need their yes.
   - It breaks `intent.md` (a success criterion or "Not in this change"): stop
     and escalate. Don't log it as a deviation.
3. Mark plan steps Done only when they exist in the branch. Anything else stays
   to-do, with where it lives if it's outside git.

## Deviations log entry

One line each:

```
- <YYYY-MM-DD> <package or step>: planned <X>; did <Y> because <reason>. Spec updated: yes/no.
```

## Then

- Update `docs/STATUS.md` with what was built and fix what it made stale
  (counts, test totals, to-do wording).
- Put the log update in the same commit as the change it describes. Leave the
  commit itself to the person.
