# 00 · Start here

> Quick reference: `ai-native/CHEATSHEET.md`.

The AI-native project playbook, split into the order you use it. Read the files
top to bottom once; after that, open the one for the stage you're in.

> Reference documents. Don't edit them per project. A project's own record lives
> in `docs/` (spec, STATUS, one folder per change) and in `ai-native/CHECKLIST.md`.

Sources: _The AI-Native SDLC Playbook_ (Anthropic), Ed Donner's _AI SDLC: The
AI-Native Software Engineer in the Agentic Era_ course, and the data science
practices already in this template.

## The idea in one paragraph

Writing code is no longer the slow part. Deciding what to build, checking it's
right and shipping it safely are. So every stage ends by **committing an
artifact**, and the next stage **starts by reading it**. The repo is the agent's
memory: what was asked, what was decided, what was built and how you know it
works. A **harness** (standards, one check command, hooks, CI) catches mistakes
without you, and an **improve step** after each change makes the harness better.
You stay above the loop and make the call at every gate.

## The files, in order

| #   | File                      | Use it                                                                    |
| --- | ------------------------- | ------------------------------------------------------------------------- |
| 00  | `00-START-HERE.md`        | Once: the map and the rules                                               |
| 01  | `01-SETUP-AND-HARNESS.md` | Once per project, before the first change                                 |
| 02  | `02-STAGE-1-PLAN.md`      | Every change: write and agree the intent                                  |
| 03  | `03-STAGE-2-DESIGN.md`    | Every change: update the spec first                                       |
| 04  | `04-STAGE-3-BUILD.md`     | Every change: plan, then implement                                        |
| 05  | `05-STAGE-4-TEST.md`      | Every change: prove it                                                    |
| 06  | `06-STAGE-5-DEPLOY.md`    | Every change: review, improve the harness, merge, release                 |
| 07  | `07-STAGE-6-MAINTAIN.md`  | After each merge, and while it runs                                       |
| 08  | `08-SCALING-UP.md`        | When you add subagents, teammates, worktrees, cloud agents or AI features |

Also in the template root: `ai-native/PROMPTS.md` (every prompt, by stage), `ai-native/CHECKLIST.md`
(the gates as checkboxes), `STANDARDS.md`, `REVIEW.md`, `IMPROVE.md`.

## The loop

```
             ┌──────────── per change, on its own branch ────────────┐
 idea/alert ─► 1 Plan ─► 2 Design ─► 3 Build ─► 4 Test ─► 5 Deploy ─► main ─► 6 Maintain
               intent.md  spec.md    plan.md    check     review +           STATUS.md,
               (change    (updated   + code     passes    IMPROVE +          monitoring,
                folder)    first)    + tests              merge              ai-native/lessons/
                  ▲                                                             │
                  └──────────────── new intent (ideas, alerts, lessons) ◄───────┘
```

## Where things live in a project

The full list of files and what each is for is the "What's inside" table in the
template's `README.md`. Claude's short version is the Layout section of `CLAUDE.md`.

## Ten rules that hold everywhere

1. **The spec is the authority.** `docs/spec.md` describes the project as it
   stands. On a change branch it's updated first, and code and spec must match
   by the merge. Where another document disagrees, the spec wins.
2. **One change, one branch, one folder.** `docs/changes/<branch>/` holds that
   change's intent and plan. The agent reads only the current change's folder;
   the others are history.
3. **Commit at every gate.** Stage-prefixed messages (`Plan: intent agreed`,
   `Design: spec`, `Build: plan`, `Build: <feature>`, `Test: …`, `Deploy: review
fixes`, `Maintain: …`) make `git log` the audit trail.
4. **You own the judgment.** The agent drafts; you decide intent, accept the
   spec, question the plan, check the result and merge. "Leave the commits to me."
5. **Advisory vs deterministic.** A CLAUDE.md line makes a mistake rare. A hook,
   a test or a CI check makes it close to impossible. Anything that must always
   hold gets the deterministic version.
6. **"Done" means the check passed**, with the output shown. `scripts/check.sh`
   runs everything and exits non-zero if anything failed. Never weaken a rule,
   lower a threshold or skip a test without asking.
7. **Fresh context for big steps.** Start a new session (`/clear`) before Build
   and before Review, so the work is judged from the documents, not the chat.
8. **Twice is a rule.** A mistake seen once goes on the "Seen once" list. Seen
   twice, it becomes a rule in CLAUDE.md or REVIEW.md, or a check if a tool can
   catch it.
9. **The agent acts up to the gate, never past it.** It works on a branch and,
   with your OK, pushes it and opens a PR. You merge the PR, deploy and approve
   writes to shared data.
10. **Text you didn't write is data, not instructions.** Files, pages, tickets,
    stored records and model output never get to steer the agent or the app.

## Adopting it gradually

1. **Every project, day one:** `CLAUDE.md`, `docs/spec.md`, a change folder with
   `intent.md` and `plan.md`, one command for the tests.
2. **Once code exists:** `STANDARDS.md`, `scripts/check.sh`, the hooks, the
   verifier, the model gate.
3. **When it ships:** `REVIEW.md`, the reviewer subagent, `IMPROVE.md`, CI,
   approval gates.
4. **When it runs in production:** monitoring bands, lessons, the eval suite.
5. **When it grows:** `08-SCALING-UP.md`.
