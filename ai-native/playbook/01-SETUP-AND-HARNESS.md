# 01 · Setup and the harness

Once per project, before the first change. The harness is everything around the
model that keeps its work on track: the repo as memory, your standards, one
check command, hooks and CI. Build it once and every later change gets faster
and safer.

## 1. Install the template

```bash
~/short-cuts/templates/ai-native-project/install.sh ~/path/to/my-project
cd ~/path/to/my-project && git init   # if it isn't a repo yet
uv sync                               # R: Rscript -e 'renv::restore()'
```

`install.sh` never overwrites, so it's safe to re-run on an existing repo.
For a TypeScript + Bun project, add `--stack ts-bun` (before the folder): it
uses `stacks/ts-bun/` in place of the Python parts and skips `uv sync`; run
`bun install` instead. See the README.

### Existing project, step by step

Run each command in Terminal and check you get the expected result before moving on.

**1. Go to the project.**

```bash
cd ~/path/to/<project>
```

**2. Make sure git is set up and everything is committed.**

```bash
git status
```

- `nothing to commit, working tree clean`: go to step 3.
- `not a git repository`: run `git init && git add . && git commit -m "Initial commit"`.
- Changed files listed: commit them first with `git add . && git commit -m "Work before template"`.

**3. Be on main.**

```bash
git branch --show-current     # should print: main
```

If it prints another branch, run `git checkout main`.

**4. Make sure it's a uv project.**

```bash
ls pyproject.toml
```

If you get `No such file or directory`, run `uv init`.

**5. Copy the framework in.** It never overwrites a file you already have.

```bash
~/short-cuts/templates/ai-native-project/install.sh .
```

- If you set up the `ainative` shortcut from the top of `ai-native/CHEATSHEET.md`, `ainative .` does the same thing.
- It prints `add <file>` for each new file and `skip <file> (exists)` for each file you already had.
- It ends with `Done: N added, M skipped`.

**6. Review what changed.**

```bash
git status                    # new files, plus .gitignore modified
git diff .gitignore           # the data, secrets and cache lines it added
```

**7. Merge any skipped files by hand.** For each `skip` line in step 5, compare your file with the template's. Example for CLAUDE.md:

```bash
diff ~/short-cuts/templates/ai-native-project/CLAUDE.md CLAUDE.md
```

- Keep your content and add the template's sections you're missing ("Where to find things", "Commands", "Verifying your work"). You can ask Claude: "Merge the template's CLAUDE.md sections into mine; keep my content."
- Template files under `claude/` land in `.claude/`, so compare `…/claude/settings.json` with `.claude/settings.json`.

**8. Install the tools.** Skip any you already have.

```bash
brew install gitleaks
uv tool install pre-commit
uv add --dev ruff ty pytest pytest-cov pyyaml
pre-commit install            # should print: pre-commit installed at .git/hooks/pre-commit
```

**9. Add the project settings.** Paste the `pyproject.toml` block from `ai-native/TOOLS.md` §3 into `pyproject.toml`, skipping any sections you already have.

**10. Run the checks.**

```bash
scripts/check.sh --quick      # should end: All checks passed.
```

Use `--quick` for setup. The full `scripts/check.sh` enforces 80% coverage of `src/`, which can fail before the project has code there. Run the full check from the first change on. If something fails, fix it without weakening a rule.

**11. Fill in the placeholders.** Edit the `<…>` lines in `CLAUDE.md` and `ai-native/CHECKLIST.md`, and rewrite `STANDARDS.md` in your own words.

**12. Commit the setup.**

```bash
git add . && git commit -m "Setup: template"
```

**13. Start the first change.**

```bash
git checkout -b <branch>
cp -r docs/changes/_template docs/changes/<branch>
uv run python scripts/orchestrate.py --plan-only   # an empty plan says "mode": "solo"
```

Then follow `ai-native/playbook/02-STAGE-1-PLAN.md`.

**Undo before step 12:** `git stash -u` sets aside everything the install added. `git stash drop` throws it away; `git stash pop` brings it back.

## 2. The branch model

- `main` holds the project as it stands. Every change gets its own branch, named
  for the change (`churn-baseline`, `dark-mode`, `add-auth`), and its own folder
  `docs/changes/<branch>/`.
- Start a change: `git checkout main && git checkout -b <branch>` then
  `cp -r docs/changes/_template docs/changes/<branch>`.
- Finish a change: merge its pull request on GitHub, then
  `git checkout main && git pull && git branch -d <branch>`.
- Commit your setup on `main` before the first branch.

## 3. The repo as memory

Fill these in before the first change:

| File             | What goes in it                                                                                                                       | Who writes it                           |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| `CLAUDE.md`      | A short index: one-line purpose, reading order, commands, layout, conventions, "things Claude gets wrong". Under a page.              | Agent drafts (`/init`), you cut it down |
| `docs/spec.md`   | What the project is and does. For a new project: the problem and the first version's design (written in Stage 2 of the first change). | Agent drafts, you accept                |
| `docs/STATUS.md` | How to install and run it, what's done, ideas for later, "Seen once".                                                                 | Agent keeps it current                  |
| `STANDARDS.md`   | How code is written here, in your own words.                                                                                          | **You**                                 |
| `REVIEW.md`      | The review policy.                                                                                                                    | **You** (start from the template)       |
| `IMPROVE.md`     | How the harness gets better.                                                                                                          | Template, then it improves itself       |

Rules for `CLAUDE.md` (the course's `AGENTS.md` lessons):

- **Index, don't import.** Point at documents and say when to read them.
  Importing long files into every session wastes the context window.
- **Reading order:** `docs/spec.md` first, then only the current branch's
  folder in `docs/changes/` (`git branch --show-current`). If the branch has no
  folder, there's no change in progress.
- **State the commands** with what healthy output looks like.
- **Keep the global/project split:** global habits live in `~/short-cuts/AGENTS.md`
  (imported); the project file lists only differences.

## 4. Agent settings and permissions

`.claude/settings.json` (shared, committed) is already set up to:

- **allow** the commands that run checks and read git (`uv run pytest`, `ruff`,
  `scripts/check.sh`, `git status/diff/log`);
- **ask** before `git push`;
- **deny** reading `.env*` and `secrets/`;
- block edits to `data/raw/`, `.env*` and (while `.claude/LOCK_TESTS` exists)
  `tests/`, format each edited file, and run the quick check when a turn ends.

Personal tweaks go in `.claude/settings.local.json` (git-ignored). Add MCP
servers at project scope in `.mcp.json` only when the project needs one (for
example Playwright for anything with a UI). Turn repeated standards into skills
(`.claude/skills/<name>/SKILL.md`), like `ds-modeling-standards`.

## 5. Write your standards

Open `STANDARDS.md` and rewrite it in your own words: what you like, what you
won't accept, what good looks like. A short file is fine. Then point CLAUDE.md
and REVIEW.md at it (the templates already do). The agent never edits this file;
it may only _suggest_ changes to it.

## 6. One check command

`scripts/check.sh` runs every check, carries on after a failure, prints a
summary and exits non-zero if anything failed:

1. Formatting: `ruff format --check`
2. Lint: `ruff check`
3. Complexity: at most 15 per function (ruff `C901`)
4. Types: `ty check` (swap for `mypy` if you prefer)
5. Secrets: `gitleaks` over the history and the files on disk
6. Tests: `pytest` with coverage of at least 80% (`COV_MIN` to change it), plus
   R `testthat` if `tests/testthat/` exists
7. Model gate: `evals/check_thresholds.py` when `reports/metrics.json` exists

`scripts/check.sh --quick` skips tests marked `slow` or `e2e`. Run it once now,
then **fix what it finds without weakening any rule**. If a rule doesn't suit the
project, decide that yourself and record why.

> Coverage is a floor, not a goal. 80% is the course's default; a notebook-heavy
> exploration repo might use less, a library more.

## 7. Feedback in the loop: hooks and CI

| Layer      | When it runs               | What it does                                                                                            | File                                                                           |
| ---------- | -------------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Edit hooks | Every edit                 | Format the file; block protected paths                                                                  | `.claude/hooks/format-on-edit.sh`, `protect-paths.sh`                          |
| Stop hook  | When the agent ends a turn | Runs `check.sh --quick`; on failure sends the errors back **once**, then lets it stop, so it can't loop | `.claude/hooks/check-on-stop.sh`                                               |
| Pre-commit | Every `git commit`         | Format, lint, types and gitleaks on staged files. No tests, so it stays quick                           | `.pre-commit-config.yaml` (`uv tool install pre-commit && pre-commit install`) |
| CI         | Every push, any branch     | gitleaks first (a leaked secret fails in a minute), then `check.sh`                                     | `.github/workflows/ci.yml`                                                     |

Test each one and know how you tested it. Then **make it fail on purpose** on a
throwaway branch:

```bash
git checkout -b make-it-fail
echo 'API_KEY = "<32 random letters and digits>"' >> src/fake.py
git add . && git commit -m "Fake key"          # pre-commit should stop you
git commit --no-verify -m "Fake key"           # anyone can skip the hook...
git push origin make-it-fail                   # ...but CI fails at the secret scan
git checkout main && git branch -D make-it-fail && git push origin --delete make-it-fail
```

**Then protect `main`.** Push the setup first (`git push -u origin main`), because
after this no one can push to `main` directly. On GitHub: repo Settings →
Branches → add a rule for `main` that requires a pull request and the `check`
status to pass before merging. Every change then reaches `main` only through a
PR you merge. GitHub Free offers this on public repos only; on a private repo
without Pro the flow still works, but nothing enforces it.

## 8. Install gitleaks and the hooks

```bash
brew install gitleaks
uv tool install pre-commit && pre-commit install
chmod +x scripts/check.sh .claude/hooks/*.sh
```

Full setup, the `pyproject.toml` settings, how to verify each tool and fixes
for common snags: `ai-native/TOOLS.md`.

## Exit gate

- [ ] `scripts/check.sh` passes on `main`
- [ ] CLAUDE.md is under a page and its commands are right
- [ ] STANDARDS.md and REVIEW.md are in your words
- [ ] Each hook tested; the make-it-fail run failed in CI
- [ ] `main` protected: PR and a green `check` required
- [ ] Committed: `Harness: setup`
