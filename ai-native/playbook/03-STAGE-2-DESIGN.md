# 03 · Stage 2: Design, update the spec first

**Purpose:** decide how the change works by describing the project as it will
be once the change is merged. The diff to `docs/spec.md` _is_ the design, and it
gets reviewed before anyone plans the build.

**Input:** `docs/spec.md` and `docs/changes/<branch>/intent.md`.
**Output:** an updated `docs/spec.md` (and mockups, if there's a UI), committed.

## Why the spec, not a design doc per change

A design doc per change goes stale the moment the next change lands. A single
spec that always describes the current project stays true, so every future
session can start from it. The intent says _why_ this change; the spec says
_what the project is_. On `main` they match the code; on a branch the spec runs
ahead of the code, and they must match again by the merge.

The first change in a new project writes the spec from scratch; every later
change edits it.

## Steps

1. Run the design prompt (below) in a session with your skills available.
2. Work through the **concerns at the top first**: the points a careful engineer
   or analyst would have escalated. Answer each and have the agent update the spec.
3. Read the spec diff against the intent: does it solve the stated problem, keep
   every constraint, and leave out what "Not in this change" excludes?
4. For UI work: ask for two or three different mockups as HTML, screenshot each
   (Playwright), choose one, and record the choice and your reasons in the spec.
5. Commit: `git add . && git commit -m "Design: spec"` (and `Design: chosen mockup`).
6. Decide whether to go on. Higher-risk work (personal data, regulated
   decisions, anything customer-facing) gets a second pair of eyes here.

## Prompt

Prompt: `ai-native/PROMPTS.md` → Stage 2, the one starting "Read docs/changes/<branch>/intent.md and update …".

## Rules for what goes in the spec

- **Describe, don't narrate.** "Users can export to CSV", not "we will add export".
- **Check every figure against today's code.** Before writing a rule or number
  for the whole project (a contrast floor, a time limit, a row count), check it
  against what exists. Say what it's measured on, and name any place that falls
  short as an exception. Check every place the rule covers, not only the usual one.
- **Every fallback the spec states needs a test** later: no connection, empty
  data, storage that can't be read, a model that times out.
- **Nothing in the code the spec doesn't describe.** The review flags it.

## Data science must-haves in the spec

- Target definition, observation window and prediction point (when would this
  run, and what's known at that moment?).
- **Split strategy that matches deployment** (time-based for anything that
  forecasts; grouped by entity when rows share an entity).
- One **primary metric** tied to the decision, plus guardrails (calibration,
  fairness slices, latency, cost per call for LLM work).
- The **baseline** and the **acceptance threshold** to beat it by. Copy the
  threshold into `evals/thresholds.yaml` now, so the gate exists before the model.

## Exit gate

- [ ] Every concern resolved or explicitly accepted
- [ ] Spec diff checked against the intent's constraints and "Not in this change"
- [ ] Thresholds copied to `evals/thresholds.yaml` (model work)
- [ ] Committed: `Design: spec`

**Measure:** time from intent to spec commit; spec edits made after Build starts.
