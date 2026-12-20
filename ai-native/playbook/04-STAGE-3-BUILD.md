# 04 · Stage 3: Build, plan first, then implement

**Purpose:** agree exactly how the change gets built before any code exists,
then build it in a fresh session from the documents alone.

**Input:** `docs/spec.md` and the change's `intent.md`.
**Output:** `docs/changes/<branch>/plan.md`, then code and tests.

## 3a. Write the plan

1. Start in **plan mode** (Shift+Tab, or `claude --permission-mode plan`).
2. Run the plan prompt. The plan has four required sections:
   - **Files that change**: every file, new or edited, with one line on why.
   - **Order of work**: in phases, each ending with something that runs and is
     tested. Shared foundations first, riskiest step early.
   - **Risks**: what could break, and how each risk is checked.
   - **Proof**: the unit, data, end-to-end and model-gate tests that prove each
     success criterion, named so you can find them later.
3. **Question the plan** until another engineer could build from `plan.md` alone:
   - What could this break? Which step is riskiest?
   - What did you decide against, and why?
   - Where could leakage creep in? What happens with no data, bad data, a timeout?
   - Which success criterion has no test in Proof?
   - Does it add a dependency? Make the case or drop it.
4. Commit: `git add . && git commit -m "Build: plan"`.

Prompt: `ai-native/PROMPTS.md` → Stage 3, the one starting "Read docs/changes/<branch>/intent.md and docs/spec.md …".

## 3b. Implement in a fresh session

1. Check you're on the branch (`git branch --show-current`).
2. `/clear` (fresh context), then run the build prompt. The agent works from the
   documents, which proves they're enough.
3. If a usage limit stops it, wait and carry on in the same session
   (`claude --continue`).
4. Commit after each phase for long builds (`Build: phase 1`), or once at the end
   (`Build: <feature>`).

Prompt: `ai-native/PROMPTS.md` → Stage 3, the one starting "Implement docs/changes/<branch>/plan.md, following its …".

## Rules while building

- **Tests first, and see them fail.** Write each new test, run it, and watch it
  fail for the right reason before writing the code. If code came first, break
  it and see the test fail. Tests that can't fail have slipped through before.
- **Mark a plan step Done only when it exists** in the branch. Anything not built
  is a to-do; say where anything kept out of git lives (a git-ignored file).
- **The plan changes when reality does.** If implementation departs from the plan,
  update `plan.md` (its deviations log) in the same commit.
- **Update the spec in the same change** whenever what the project does changes.
- **No weakening the harness:** no lowered threshold, disabled rule or skipped
  test without asking.
- **Bug fixes start with a failing test**, then `touch .claude/LOCK_TESTS`, then
  the fix, then `rm .claude/LOCK_TESTS`.

## Autonomy

Once the harness is in place, routine work (tight spec, small blast radius, good
coverage) can run in **auto mode**. Your review then shifts from watching edits
to reviewing the finished artifacts. Keep plan mode for anything risky or new.

## Exit gate

- [ ] `plan.md` committed before any code
- [ ] Every success criterion mapped to a test in Proof
- [ ] Build ran in a fresh session; every phase's tests pass
- [ ] `plan.md` and `spec.md` match what was built
- [ ] Committed: `Build: <feature>`

**Measure:** share of changes that pass on the first implementation pass; rework
cycles per change; repeat mistakes that CLAUDE.md should have caught.
