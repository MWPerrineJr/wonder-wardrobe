# Plan: <short name>

Branch: `<branch>` · From: intent.md and spec.md (<commit SHA or date>) · Approved by: <name> on <YYYY-MM-DD>

## Files that change

- `src/<pkg>/data.py` (new): load and validate raw data
- `src/<pkg>/features.py` (new): feature pipeline
- `tests/test_features.py` (new)
- `docs/spec.md`: <sections updated>
- <…>

## Order of work

<Phases. Each ends with something that runs and is tested. Shared foundations
first, the riskiest step early. Mark a phase Done only when what it describes
exists in the branch.>

### Phase 1: <name> — to do

1. <step>

### Phase 2: <name> — to do

1. <step>

## Work packages

<!-- Optional. Leave the table empty for a solo build. Fill it to let the
orchestrator run builders in parallel (ai-native/playbook/08 §G); the team size comes from
`uv run python scripts/orchestrate.py --plan-only`, not from judgment.
- Each package owns files no other package owns. A file two packages need goes
  in a prepare package (often P0) that the others depend on.
- Size: S (under an hour of agent work), M (a few hours), L (most of a day).
- Skill: one from .claude/skills/ the builder should load, or –. Use
  `ds-modeling-standards` for any package that touches data, features or models,
  `data-contract-tests` for loaders and input checks, `write-eval-cases` for
  LLM or agent features, `r-parity` for R ports. Builders always load
  `test-first` and `stay-in-owned-paths`. -->

| ID  | Owns (files) | Depends on | Size | Skill |
| --- | ------------ | ---------- | ---- | ----- |

## Risks

- <e.g. target leakage through <feature>; checked by <test>>
- <e.g. what this could break elsewhere; checked by <test>>

## Alternatives considered and rejected

- <approach>: rejected because <reason>
- New dependencies, and the case for each: <none | name: why a library beats custom code>

## Proof

<Every success criterion in intent.md, and the test or check that proves it.>

| Success criterion            | Proved by                     |
| ---------------------------- | ----------------------------- |
| 1. `scripts/check.sh` passes | `scripts/check.sh`            |
| 2. <…>                       | `tests/test_<…>.py::test_<…>` |
| 3. <metric>                  | `evals/check_thresholds.py`   |

## Deviations log

| Date | What changed from the plan | Why |
| ---- | -------------------------- | --- |
|      |                            |     |
