---
name: statistical-validity-review
description: "Read-only check that reported results mean what they claim: metric fits the decision, baseline and uncertainty present, no test-set tuning, multiple comparisons or Simpson's paradox. Use in the Data and statistical validity pass when a diff reports metrics or conclusions."
---

# Statistical validity review (read-only)

## Questions, in order

1. **Metric matches the decision.** Compare with `intent.md`'s Cost of being
   wrong. Accuracy on imbalanced data, ROC-AUC when only the top-k matters, or
   RMSE when large errors don't matter more: finding.
2. **Baseline next to every number.** The trivial baseline and the current rule
   (from intent.md's Current baseline), same split, same metric. Missing:
   Important.
3. **Uncertainty.** CV fold spread or a bootstrap CI on every reported metric.
   A difference smaller than the spread isn't a result.
4. **Threshold choice.** A decision threshold chosen on the test set, or
   `thresholds.yaml` changed in the same diff as the model that just meets it:
   finding.
5. **Test set used once.** Repeated evaluation on the test set while iterating
   is tuning on it.
6. **Multiple comparisons.** Many models, features or segments tried and only
   the best reported, with no correction or held-out confirmation.
7. **Subgroups.** Slices the spec names (or obvious ones: segment, region,
   period) reported; an aggregate that hides a reversal (Simpson's paradox).
8. **Causal language.** "Drives", "causes", "impact of" from a predictive model
   or feature importance: finding unless the method supports it.
9. **Reproducible.** Seeds fixed; `reports/metrics.json` has `git_sha` and
   versions; the run is one command.

## Severity

Important when it changes a number or the conclusion someone would act on.
Wording-only issues (a missing unit, a vague label) are Nits.

Report as `path:line` · Data and statistical validity · what's wrong · how it
would mislead · rule (`ds-modeling-standards` #4–#7, or REVIEW.md).
