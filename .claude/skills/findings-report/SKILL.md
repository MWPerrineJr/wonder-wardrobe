---
name: findings-report
description: "Format and rank review findings: Important vs Nits per REVIEW.md, path:line, evidence and a concrete failing case, at most five nits, and what was reviewed. Use at the end of every review."
---

# Findings report

## Before writing

- Drop any finding you can't support from the code. Unsupported means unreported.
- Merge duplicates: one finding per root cause, listing every location.
- Drop what ruff or CI already enforces, notebook outputs, `data/`, `reports/figures/`.

## Important

Only what would give a wrong number or misleading result, leak data, break a
run or behaviour that should work, or break a rule in `CLAUDE.md`.

```
1. `src/pkg/features.py:42` · Data and statistical validity
   What: rolling mean includes the prediction day.
   Case: a customer who churns on day D has their day-D activity in the feature.
   Rule: ds-modeling-standards #3 (no information after the prediction point).
   Confirmed: yes | unconfirmed: <what would confirm it>
```

Order by impact: wrong results and leakage first, then broken behaviour, then
rule breaks.

## Nits

At most five, one line each: `path:line` · the issue. Then "N more nits not
listed" if there were more.

## Ending

Write "None" under an empty heading. End with one line:
`Reviewed <branch> against <base>, <first>..<last> commit; passes: <all | all
but X (why)>.`

## Never

Approve, block, or say "ready to merge". Findings inform the person; they decide.
