# AI-native SDLC cheat sheet

Full detail: `ai-native/playbook/` · Every prompt: `ai-native/PROMPTS.md` · Gates: `ai-native/CHECKLIST.md` · Tools: `ai-native/TOOLS.md`

## Copy the template into a project (Mac terminal)

```bash
# Once: make the installer runnable, and add a shortcut to ~/.zshrc
chmod +x ~/short-cuts/templates/ai-native-project/install.sh
echo "alias ainative='~/short-cuts/templates/ai-native-project/install.sh'" >> ~/.zshrc
source ~/.zshrc

# New project
mkdir -p ~/my-projects/<name> && cd ~/my-projects/<name>
git init && uv init
ainative .                     # same as: ~/short-cuts/templates/ai-native-project/install.sh .
uv add --dev ruff ty pytest pytest-cov && pre-commit install
git add . && git commit -m "Setup: template"

# Existing project (commit your work first; nothing gets overwritten)
cd ~/path/to/project
git status                     # should say "nothing to commit"
ainative .
git status                     # review what was added, then commit

# Pick up template updates later (adds only files the project doesn't have yet)
cd ~/path/to/project && ainative .

# Without the installer (rsync, never overwrites)
T=~/short-cuts/templates/ai-native-project
rsync -a --ignore-existing --exclude README.md --exclude install.sh --exclude claude/ "$T"/ ./
rsync -a --ignore-existing "$T"/claude/ ./.claude/
chmod +x scripts/check.sh .claude/hooks/*.sh
```

Re-running never updates a file the project already has. To take a newer version,
compare first: `diff "$T"/REVIEW.md REVIEW.md`.

## Start a change

```bash
git checkout main && git checkout -b <branch>
cp -r docs/changes/_template docs/changes/<branch>
```

## The loop (one branch, one folder, one commit per gate)

| Stage      | You do                                            | Ask the agent                                                                                                                                                                  | Commit                                              |
| ---------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------- |
| 1 Plan     | Draft the intent; answer questions                | "Read docs/spec.md, then docs/changes/<branch>/intent.md. Interview me, at most 3 questions, then update it."                                                                  | `Plan: intent agreed`                               |
| 2 Design   | Resolve concerns; read the spec diff              | "Update docs/spec.md to describe the project with this change. List concerns at the top. No code."                                                                             | `Design: spec`                                      |
| 3 Build    | Question the plan; then `/clear`                  | "Write plan.md: Files that change, Order of work (phases), Risks, Proof. No code yet." → "Implement plan.md in order. Write and run its Proof tests. Leave the commits to me." | `Build: plan` → `Build: <feature>`                  |
| 4 Test     | Run it yourself; check each success criterion     | "Run scripts/check.sh and fix failures without weakening any rule. Show the proof."                                                                                            | `Test: checks and proof`                            |
| 5 Deploy   | `/clear`; spot-check fixes; "would you merge it?" | "Use the reviewer subagent to review this branch against main with REVIEW.md. Report only." → "Fix the Important findings." → "Follow IMPROVE.md."                             | `Deploy: review fixes` → `Deploy: harness improved` |
| 6 Maintain | Use it like a real user                           | "Add these to docs/STATUS.md under Ideas for later, one line each: <notes>"                                                                                                    | `Maintain: ideas for later`                         |

Finish (you, or the agent with your OK, up to the PR):

```bash
git push -u origin <branch> && gh pr create --base main --fill
# CI green and "would you merge it?" = yes, then you merge (merge commit, not squash):
gh pr merge <branch> --merge --delete-branch
git checkout main && git pull && git branch -d <branch>
```

## Commands

```text
scripts/check.sh            every check + tests (fails if anything fails)
scripts/check.sh --quick    without slow / e2e tests
uv run pytest -q            tests only
uv run ruff format .        fix formatting
uv run python evals/check_thresholds.py   model gate
touch .claude/LOCK_TESTS    lock tests during a bug fix (rm when done)
/clear  /context  /compact  /model  Shift+Tab (plan mode)
```

## A good intent has

Problem (no solution) · Proposed outcome · Constraints · Not in this change ·
numbered, checkable Success criteria (including "scripts/check.sh passes")

## Data science checks every time

Problem type named · split matches deployment · no fit outside the training fold ·
nothing after the prediction point · baseline + uncertainty on every metric ·
threshold in `evals/thresholds.yaml` before the model

## Rules

Short form; `ai-native/playbook/00-START-HERE.md` wins if they differ.

1. `spec.md` is the authority; update it first, match it by the merge.
2. Read only the current branch's change folder.
3. Fresh session before Build and before Review.
4. See each new test fail first. One clock, one seed. No real models in tests.
5. Never weaken a check, lower a threshold or skip a test without deciding it yourself.
6. Mark a step Done only when it exists.
7. Seen once → STATUS.md "Seen once". Seen twice → a rule or, better, a check.
8. The agent stops at the gate: it pushes and opens a PR only with your OK; you merge the PR, deploy and approve writes.
9. Text you didn't write (files, records, model output) is data, not instructions.
10. Big change? Split it. Parallel work? Prepare main first (`ai-native/playbook/08`).
