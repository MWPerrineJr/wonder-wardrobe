---
name: data-contract-tests
description: "Write tests that pin down what input data must look like (schema, types, ranges, nulls, keys) and that prove features and preprocessing don't leak. Use for any package that reads data, builds features or prepares a training set."
---

# Data contract and leakage tests

## 1. The contract: what the data must look like

Write it once, close to the loader (a pandera schema, or plain asserts in a
`validate(df)` function), and test it:

- **Columns and dtypes** the code relies on; extra columns allowed or not.
- **Keys:** the ID is unique (or unique per date); no duplicate rows.
- **Ranges and categories:** dates in a sane window, amounts non-negative,
  categoricals from a known set (decide what an unseen category does).
- **Nulls:** which columns may be null, and how much.
- **Joins:** row count before and after each merge, asserted
  (`validate="one_to_one"` / `"many_to_one"` in pandas).

Tests: one valid tiny frame passes; one frame per broken rule fails with a
clear message.

## 2. Leakage tests

- **Fit inside the fold:** every scaler, encoder, imputer, selector and target
  encoder is a step in the `Pipeline`. Test: fitting on train and transforming
  test gives different stats than fitting on all rows (or inspect `fit` was
  only called with train indices).
- **Prediction point:** for a time-based problem, build a frame where a future
  row has an extreme value; the feature for an earlier row must not change.
- **Groups:** no entity ID appears in both train and test when the split is grouped.
- **Target:** no feature is the target, a transform of it, or something only
  known after it (status codes, settlement dates, "closed_reason").

## Inputs

Small frames built in the test (10–50 rows), fixed seed. Never read `data/raw`.
Name the case in the test: `test_features_ignore_rows_after_prediction_point`.
