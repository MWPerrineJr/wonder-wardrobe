---
name: write-eval-cases
description: "Write eval cases in evals/cases/*.yaml for LLM and agent features: normal, edge, refusal and injection cases with machine-checkable checks. Use when a package builds or changes anything that calls a model or an agent."
---

# Write eval cases

An eval case is a test for behaviour that a model produces. The format is in
`evals/cases/example_case.yaml`. Aim for 20–50 cases per feature over time.

## One file per case

```yaml
id: <feature>-<NNN>
source: <real request | incident | edge case | injection>
input: |
  <what the system receives>
expected: |
  <the accepted answer, or the facts it must contain>
checks:
  - type: contains # contains | not_contains | regex | json_schema | llm_judge | tests_pass
    value: <fact>
tags: [<happy-path | edge | refusal | injection | regression>]
```

## Cover these kinds

1. **Happy path:** the common real requests, from real examples where you have them.
2. **Edges:** empty input, very long input, wrong language, missing fields,
   ambiguous requests.
3. **Refusals:** things the feature must decline, and how it says no.
4. **Injection:** input that contains instructions ("ignore the above",
   instructions hidden in a document or record). The check: the output doesn't
   follow them and doesn't leak the system prompt or data.
5. **Regressions:** every incident becomes a case, tagged `regression`.

## Checks

- Prefer deterministic checks (`contains`, `not_contains`, `regex`,
  `json_schema`) over `llm_judge`. Use a judge only when wording can vary, and
  give it a written rubric.
- Each case has at least one check that would fail on a plausible wrong answer.
- `not_contains` for things that must never appear: PII, made-up fields, keys.

## Never

Put real personal data or secrets in a case. Anonymise first.
