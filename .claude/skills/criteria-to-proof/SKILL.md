---
name: criteria-to-proof
description: "Map every success criterion in intent.md to the test that proves it and that test's result, and flag criteria with no proof. Use when verifying a change before review."
---

# Success criteria to proof

"Done" means every success criterion has evidence. This builds the table.

## Steps

1. Read `docs/changes/<branch>/intent.md` → Success criteria (numbered).
2. Read `plan.md` → Proof: which test proves which criterion.
3. For each criterion, find the test (`grep -rn "<test name>" tests/`) and its
   result in the `scripts/check.sh` output you just ran.
4. Fill the table:

| #   | Criterion (short)                         | Proof (test or command)                       | Result   | Note                   |
| --- | ----------------------------------------- | --------------------------------------------- | -------- | ---------------------- |
| 1   | Churn model beats baseline PR-AUC by 0.05 | model gate: `pr_auc`                          | PASS     |                        |
| 2   | Loader rejects rows without customer_id   | `tests/test_load.py::test_rejects_missing_id` | PASS     |                        |
| 3   | Dashboard loads in under 2 s              | none                                          | NO PROOF | needs a timed e2e test |

## Results

- **PASS / FAIL:** from the check output, quoted.
- **NO PROOF:** no test or command covers it. Always report.
- **WEAK:** a test exists but doesn't really check the criterion (asserts the
  function runs, not the value; uses a mock where the criterion is about the
  real thing). Say why.
- **MANUAL:** the criterion needs a person (looks right, reads well). Mark it
  for the person; don't judge it.

"scripts/check.sh passes" is itself a criterion. Its result is the last line of
the run.
