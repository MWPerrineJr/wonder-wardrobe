---
name: read-check-output
description: "How to read scripts/check.sh output: find each FAIL, quote the exact failing line, and tell a real failure from an environment problem. Use every time check.sh runs, before reporting."
---

# Read check.sh output

`scripts/check.sh` runs every check even after one fails, then prints a summary
of `PASS` / `FAIL` / `SKIP` lines and ends with `All checks passed.` or a failure line.

## Steps

1. **Start at the summary.** List every FAIL and SKIP.
2. **For each FAIL, scroll up to its `=== <name>:` block** and quote the first
   line that says what's wrong (the assertion, the ruff code and location, the
   ty error, the gitleaks finding, the coverage total).
3. **Classify it:**

| Looks like                                                                    | Kind                                | Report as                                   |
| ----------------------------------------------------------------------------- | ----------------------------------- | ------------------------------------------- |
| assertion error, wrong value, ruff/ty error in changed code                   | Real failure                        | FAIL with path:line                         |
| `command not found`, `gitleaks is not installed`, missing `.venv`, no network | Environment                         | ENV: what's missing; not a code verdict     |
| Coverage below `COV_MIN`                                                      | Real (full run only)                | FAIL with the total and the uncovered files |
| `SKIP Model gate (no reports/metrics.json yet)`                               | Expected if no model work           | Note it; FAIL if the plan has model work    |
| `SKIP Tests (R)`                                                              | Expected unless the plan has R work | Same                                        |

4. **Check it ran what it should:** the full run (not `--quick`) when
   verifying before review; the test count isn't zero.

## Never

Re-run until it passes, edit anything, or call a FAIL "flaky" without evidence
(the same test failing and passing on unchanged code). Report what you saw.
