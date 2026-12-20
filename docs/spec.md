# Spec: <project name>

What this project is and does, as it stands. It's the authority: where another
document disagrees, this one wins. On `main` it matches the code. On a change
branch it's updated first, in Stage 2, and spec and code must match by the merge.
Describe the project; don't narrate the change.

Skills applied: <e.g. ds-modeling-standards v1> · Changes that shaped it: see `docs/changes/`

## The project

### The problem

<What couldn't be done before this project, and who feels it.>

### What it is

<Two or three sentences: what it does, for whom, and how success is judged.>

## Concerns

<!-- Open risks a careful engineer or analyst would escalate. Each one resolved
or explicitly accepted before Build. -->

| Concern           | Why it matters | Owner | Resolution |
| ----------------- | -------------- | ----- | ---------- |
| Leakage risk: <…> |                |       |            |

## Requirements

<Numbered, so plans and tests can cite them. Describe behaviour, not code.>

- **R1** <…>
- **R2** <…>
- Non-functional: reproducible from a clean checkout with one command; seeds
  fixed; <runtime / cost / speed limits, each saying what it's measured on>

### Fallbacks

<What happens with no data, bad data, no connection, a timeout, a model that
fails. Each one needs a test.>

- <…>

## Data and model (data / model work)

### Data

| Source | Grain (one row = …) | Time range | Owner / access | Known issues |
| ------ | ------------------- | ---------- | -------------- | ------------ |
|        |                     |            |                |              |

- Joins and keys: <…>
- PII / sensitive fields and how they are handled: <…>

### Target and timing

- Target / outcome definition: <exact definition, including edge cases>
- Prediction point: <when the model runs and what is known at that moment>
- Observation window: <period used to build features>
- Label window: <period over which the outcome is observed>

### Evaluation design

- Split strategy: <time-based / grouped by entity / stratified random, and why it matches deployment>
- Primary metric: <metric> because <link to the decision and error costs>
- Guardrail metrics: <calibration, fairness slices, latency, cost per call, …>
- Baseline: <what and its score>
- Acceptance threshold: <primary metric ≥ X and ≥ Y above baseline> (copied into evals/thresholds.yaml)
- Uncertainty: <bootstrap CI, CV folds, or repeated seeds>

### Approach

- Candidate methods, simplest first: <baseline → linear/GLM → tree ensemble → …>
- For causal work: identification strategy and assumptions (<DAG, confounders, design>)
- For LLM work: model, prompt strategy, retrieval, eval set

## Architecture and deliverables

<Notebook / report / package / API / dashboard / model artifact, and where each lives.>

- How the code is laid out: <src/<pkg>/ modules and what each owns>
- Libraries, and why each: <…>

### API / interfaces (if any)

<Endpoints, CLI commands or functions other code relies on, with inputs and outputs.>

### Visual design (if any)

<Chosen mockup and why; fonts, colors, tone, or a pointer to the brand skill.>

## Testing

- Unit: <pytest / testthat, what they cover>
- Data contracts and leakage: <…>
- Model gate and evals: <thresholds.yaml, evals/cases/>
- End-to-end / visual: <if any>
- Coverage floor: <80%>

## Not in the project yet

- <Things people might assume it does, and doesn't.>
