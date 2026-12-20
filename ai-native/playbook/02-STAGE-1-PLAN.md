# 02 · Stage 1: Plan, agree the intent

**Purpose:** turn a vague ask into a short, version-controlled statement of the
problem and of what success looks like, before anyone touches data or code.
This is the cheapest place to fix a misunderstanding.

**Input:** an idea, ticket, stakeholder ask, an "Ideas for later" line, or a
monitoring alert. **Output:** `docs/changes/<branch>/intent.md`, committed.

## Steps

1. Start the branch and the folder:
   ```bash
   git checkout main && git checkout -b <branch>
   cp -r docs/changes/_template docs/changes/<branch>
   ```
2. Write a first draft yourself, or a few lines of notes. The intent is yours:
   the agent helps you sharpen it, not invent it.
3. Have the agent **interview you** (prompt below). Answer each question. Cap it
   (for example "at most three questions") for small changes.
4. Read the diff in your editor's source control view and fix anything the agent
   got wrong.
5. Commit: `git add . && git commit -m "Plan: intent agreed"`.

## Prompt

Prompt: `ai-native/PROMPTS.md` → Stage 1, the one starting "Read docs/spec.md, then docs/changes/<branch>/intent.md. …".

## What a good intent has

| Section                | Test it passes                                                                                                                                           |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Problem**            | Says what can't be done today and who feels it, with no solution in it                                                                                   |
| **Proposed outcome**   | Describes what's different afterwards, as the user sees it                                                                                               |
| **Constraints**        | The rules the solution must keep: stack, data, privacy, performance, "no new dependencies unless the plan makes the case"                                |
| **Not in this change** | Names the tempting neighbours you're leaving out. This is what stops scope creep                                                                         |
| **Success criteria**   | Numbered, each one checkable by a command, a test or a look. Include "`scripts/check.sh` passes" and the proof you want (a test, a screenshot, a metric) |

Bad signs: success criteria like "works well" or "is fast"; a problem that is
really a solution ("add a dropdown"); no "Not in this change".

## Data science questions to settle here

- Is this a **prediction**, **inference/causal**, **description** or
  **generation** problem? They need different designs, and mixing them up is
  the most common source of rework.
- What **action** will someone take with the output, and what's the cost of a
  wrong answer in each direction (false positive vs false negative)?
- What's the **current baseline** (rule of thumb, existing model, or "do
  nothing")? Every result will be judged against it.

## Guardrails

- No code, no data pulls, no spec changes in this stage.
- If the intent and the spec disagree about how the project works today, the
  spec wins; note the conflict as an open question.
- A change too big for one page of intent is two changes.

## Exit gate

- [ ] Every success criterion is checkable
- [ ] "Not in this change" is filled in
- [ ] Open questions answered or carried forward on purpose
- [ ] Committed: `Plan: intent agreed`

**Measure:** time from first conversation to committed intent (hours, not weeks);
share of intents that survive to a spec.
