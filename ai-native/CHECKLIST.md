# Project checklist: <project name>

The playbook's gates as checkboxes. Tick items as you go and commit this file
with the artifacts. Details for each step are in `ai-native/playbook/`; prompts in `ai-native/PROMPTS.md`.

Started: <YYYY-MM-DD> · Owner: <name> · Source of truth for tickets: <repo | Jira | Notion | none>

## Part 1: Once per project

### Setup

- [ ] Template copied in (`install.sh`) and placeholders filled in `CLAUDE.md`
- [ ] Global `AGENTS.md` imported by `CLAUDE.md` (or overrides noted)
- [ ] Environment created (`uv sync` / `renv::restore()`), one-command test run works
- [ ] `data/raw/` is git-ignored and protected by the hook
- [ ] `.env.example` lists every secret the project needs (no real values)
- [ ] `docs/spec.md` and `docs/STATUS.md` started from the templates
- [ ] Committed on `main`: `Setup: template`

### Harness

- [ ] `STANDARDS.md` rewritten in my own words
- [ ] `REVIEW.md` tailored to this project
- [ ] Dev tools added (`uv add --dev ruff ty pytest pytest-cov`), gitleaks installed
- [ ] `scripts/check.sh` passes, with no rule weakened
- [ ] Pre-commit installed and tested (`pre-commit install`)
- [ ] Stop hook tested: a failing check is sent back once, then it stops
- [ ] CI runs on push and passes
- [ ] Make-it-fail: a fake key was stopped by pre-commit and failed CI
- [ ] Setup pushed, then `main` protected: PR and a green `check` required
- [ ] Committed: `Harness: setup`

## Part 2: Per change

For each new change, paste a copy of the `### Change` block below just above
Part 3, and fill in the branch name.

### Change: <branch>

#### Stage 1: Plan

- [ ] Branch made from `main`; `docs/changes/_template` copied to `docs/changes/<branch>/`
- [ ] Problem described to Claude in plain language and brainstormed
- [ ] Problem type named: prediction / causal / descriptive / generative (data / model work)
- [ ] Decision, decision maker and cost of errors written down (data / model work)
- [ ] Current baseline identified
- [ ] Interviewed by the agent; answers in `intent.md`
- [ ] Numbered, checkable success criteria; "Not in this change" filled in
- [ ] Committed: `Plan: intent agreed`

#### Stage 2: Design

- [ ] `docs/spec.md` updated to describe the project with this change, skills loaded
- [ ] Concerns at the top resolved or explicitly accepted
- [ ] Spec diff checked against the intent's constraints and "Not in this change"
- [ ] Target, prediction point and observation window defined (model work)
- [ ] Split strategy matches how the model will be used (model work)
- [ ] Primary metric, guardrails, baseline and threshold set; `evals/thresholds.yaml` filled (model work)
- [ ] Mockups made and one chosen, with reasons in the spec (UI work)
- [ ] Committed: `Design: spec`; go / no-go decided

#### Stage 3: Build

- [ ] `plan.md` written in plan mode: Files that change, Order of work (phases), Risks, Proof
- [ ] Plan questioned (what it could break, riskiest step, alternatives, leakage)
- [ ] Every success criterion mapped to a test in Proof
- [ ] Committed: `Build: plan` before any code
- [ ] Built in a fresh session from the documents
- [ ] Each new test seen failing for the right reason first
- [ ] `plan.md` and `spec.md` updated wherever the build departed from them
- [ ] Committed: `Build: <feature>`

#### Stage 4: Test

- [ ] `scripts/check.sh` passes, output shown
- [ ] Data contract and leakage checks pass (data work)
- [ ] Model gate passes; eval pass rate recorded (model / LLM work)
- [ ] Bug fixes started from a failing test with `.claude/LOCK_TESTS` on
- [ ] `verifier` subagent run
- [ ] I ran it myself and checked every success criterion by hand
- [ ] Committed: `Test: checks and proof`

#### Stage 5: Deploy

- [ ] Reviewed in a fresh session by the `reviewer` subagent against `REVIEW.md`
- [ ] Second, independent review (higher-risk changes)
- [ ] Important findings fixed; fixes spot-checked by me; committed `Deploy: review fixes`
- [ ] `IMPROVE.md` followed; committed `Deploy: harness improved`
- [ ] Branch pushed and PR opened (by me, or the agent with my OK)
- [ ] CI green on the PR
- [ ] "Would you merge it?" answered yes
- [ ] PR merged by me (merge commit); `main` pulled; branch deleted
- [ ] Model card / README / changelog updated
- [ ] Release gate respected; rollback tested

## Part 3: Ongoing

### Stage 6: Maintain

- [ ] Used it like a real user after the merge; ideas added to `docs/STATUS.md`
- [ ] `docs/STATUS.md` current (what's done, counts, test totals)
- [ ] Monitoring metric chosen and `monitoring/bands.yaml` configured (production)
- [ ] `monitoring/detect.py` scheduled (cron / GitHub Actions)
- [ ] Triage owner named
- [ ] Incidents written up in `ai-native/lessons/` and turned into evals or tests
- [ ] New intents from ideas, alerts and lessons fed back to Stage 1

## Changes

| Branch | Merged | What it added |
| ------ | ------ | ------------- |
|        |        |               |

## Decisions log

| Date | Decision | Why | Artifact / commit |
| ---- | -------- | --- | ----------------- |
|      |          |     |                   |
