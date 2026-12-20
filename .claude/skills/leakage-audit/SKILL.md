---
name: leakage-audit
description: "Read-only audit of a diff for target, temporal, group and preprocessing leakage, tracing each feature to its source and timestamp. Use in the Data and statistical validity pass of every review that touches data, features or models."
---

# Leakage audit (read-only)

Leakage makes a model look better than it will be. It's always **Important**.

## 1. Find the prediction point

From `intent.md` / `spec.md`: when is the prediction made, and what is known at
that moment? If the spec doesn't say, that's a finding (Described by spec.md).

## 2. Trace every new or changed feature

For each feature in the diff (`git diff main...HEAD -- src/ notebooks/`):

- **Source:** which table/column it comes from.
- **Timestamp:** which date it's filtered on. Every aggregate, window, lag or
  join must be bounded by the prediction point (`<`, not `<=`, if the event day
  itself isn't known yet).
- **Known after the fact?** Status, outcome, settlement, closed or resolved
  fields, anything updated later. Flag it.
- **Target in disguise:** the label, a transform of it, or a near-copy.

## 3. Preprocessing

Search: `grep -n "fit\|fit_transform\|StandardScaler\|SimpleImputer\|Encoder\|SelectK\|TargetEncoder" <files>`.
Every learned transform must be inside the `Pipeline` / recipe and fit on the
training fold only. `fit_transform` on the full frame before the split is a
finding. So is feature selection or target encoding done once before CV.

## 4. The split

- Time-based problems: split by time, test after train, no shuffling.
- Shared entities (customer, patient, device): grouped split; the same ID in
  train and test is a finding.
- Hyperparameters tuned on the test set, or the test set used more than once.

## Report each finding as

`path:line` · Data and statistical validity · what leaks · a concrete row or
case where it inflates the metric · rule broken (`ds-modeling-standards` #2/#3).
If you can't confirm without running code, report it as unconfirmed and say
what would confirm it.
