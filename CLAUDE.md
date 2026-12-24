# The Standing Chair

This project builds a SaaS web application for businesses in the beauty and wellness industry.

Global rules: @~/short-cuts/AGENTS.md
Project rules and the reasons behind them: @AGENTS.md
<!-- Delete the line above if this project has no AGENTS.md. Where the two
disagree, AGENTS.md wins for this project. -->

## Where to find things

1. `docs/spec.md`: what this project is and does. Read it first. It's the
   authority: where another document disagrees, the spec wins. On a change
   branch it's updated first, and spec and code must match by the merge.
2. `docs/changes/<branch>/`: the change in progress (`intent.md` = why and what
   success looks like, `plan.md` = how). Read only the folder for
   `git branch --show-current`. Other folders are history: don't read them.
   No folder means no change in progress.

Also: `STANDARDS.md` (how code is written; never edit it, suggest changes),
`REVIEW.md` (the review policy), `IMPROVE.md` (follow it at Deploy, after the
review fixes and before the merge), `sessions.md` and `roadmap.md`
(how to run it, what's done, ideas), `ai-native/PROMPTS.md` and `ai-native/playbook/` (the process,
read only when asked).

## Commands

- Every check: `scripts/check.sh` → ends with `All checks passed.` (starts the local test stack)
- Quick (format, lint, types, unit tests, migrations, secrets): `scripts/check.sh --quick`
- Setup: `bun install`
- Unit tests: `bun run test`
- Lint / format: `bun run lint` / `bun run format`
- Types: `bun run typecheck`
- Database and browser tests: `bun run e2e:stack`, then `bun run test:db` and `bun run test:e2e:full`
- Team plan: `uv run python scripts/orchestrate.py --plan-only` → `"mode": "solo"` or `"team"`
- Retro: `uv run python scripts/improve_report.py` (IMPROVE.md loop 2)

## Verifying your work

Run `scripts/check.sh` before reporting any task complete, and show the output.
If a test fails, fix the code, not the test. Never skip, delete or loosen a test,
weaken a rule or add a disable comment (`eslint-disable`, `@ts-ignore`,
`@ts-expect-error`) without asking.

## Working on a change

- When a change alters what the project does, update `docs/spec.md` in the same change.
- Mark a plan step Done only when it exists in the branch; anything else is a to-do.
  Check with `git ls-files <path>` first: a file kept out of git (`.gitignore`,
  `.git/info/exclude`) isn't in the branch, so the step reads "done locally".
- If the build departs from `plan.md`, update it (deviations log) in the same commit.
- Update the status file when a piece of work finishes, then fix what it made stale.
- Review every code change against `REVIEW.md` before pushing it, and again before
  merging if it changed since. Show the person the findings first.
- Get a second, independent review from Codex each time too: `codex review --uncommitted`
  before pushing, `codex review --base origin/main` before merging. Check each of its
  findings against the code, then show the person one combined list. Claude decides; when it
  disagrees with Codex, it tells the person why and records it in `plan.md` ("Review decisions").
- Leave the commits to the person unless asked. Never force-push, rebase or amend
  commits that are already pushed.
- Multi-agent builds: `claude --agent orchestrator` (ai-native/playbook/08 §G). The team
  size comes from the script, never from judgment.

## Testing

- See each new test fail for the right reason before writing the code.
- Test every fallback the spec states, from each state it can start in.
- One clock and one seed per test; freeze the clock in screenshot comparisons.
- Tests never call real external services or models: use the project's fakes.
- Python is only for `scripts/orchestrate.py` and `scripts/improve_report.py`, via `uv run`.

## Conventions

- Never read or edit `.env*`; the person adds keys there. Update `.env.example` instead.
- Authorization happens on the server; client checks are for display only.

## Things Claude gets wrong

<!-- Twice is a rule: when Claude repeats a mistake, add the correction here (IMPROVE.md).
Tag each rule so the retro can tell whether it works: (R<n>, added <branch>, <YYYY-MM-DD>). -->

- A guard's test runs the server function itself, not a copy or only the
  helper it calls. Check: delete the guard's call and see a test fail
  (R1, added preview-test-payments, 2026-12-22)
- Before building a rule for a kind of record, search for every place that
  reads or changes it (e.g. `from("shops")`, callers of `cancelBooking`) and
  list them in plan.md (R2, added preview-test-payments, 2026-12-22)
