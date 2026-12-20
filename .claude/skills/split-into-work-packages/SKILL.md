---
name: split-into-work-packages
description: "Turn plan.md's Order of work into a Work packages table the orchestrator can run: packages that own disjoint files, a prepare package for shared files, dependencies and S/M/L sizes. Use when plan.md has no Work packages table or the plan-only run looks wrong."
---

# Split a plan into work packages

The table drives `scripts/orchestrate.py`. The script sizes the team from it, so
a bad table means a bad team. Fix the table, never the team.

## Steps

1. Read `plan.md`: Files that change, Order of work, Proof. List every file the
   change touches, including tests.
2. **Assign each file to exactly one package.** Group files that change together
   for one behaviour (code + its test). A package is something one builder can
   finish and prove on its own.
3. **Shared files go in a prepare package.** A file two packages need (a shared
   schema, `conftest.py`, a config, `pyproject.toml`, an `__init__.py` that
   exports both) goes in `P0`. Every package that needs it depends on `P0`.
4. **Dependencies only where needed.** B depends on A only if B's code or tests
   import or read something A creates. Fewer dependencies means more parallel work.
5. **Size honestly:** S under an hour of agent work, M a few hours, L most of a
   day. Split any L that has two separable behaviours.
6. **One skill per package**, or `–`. Use `ds-modeling-standards` for anything
   that touches data, features or models; `data-contract-tests` for input checks;
   `write-eval-cases` for LLM evals; `r-parity` for R ports.
7. If everything is one package, leave the table empty: that's a solo build.

## Format

```
| ID | Owns (files) | Depends on | Size | Skill |
|---|---|---|---|---|
| P0 | `src/pkg/schema.py`, `tests/conftest.py` | – | S | – |
| P1 | `src/pkg/features.py`, `tests/test_features.py` | P0 | M | ds-modeling-standards |
```

## Check before showing the person

- No file appears in two rows. No file in Files that change is missing.
- No dependency cycle. Every ID in Depends on exists.
- Every Proof test is owned by the package that builds what it proves.
- Run `uv run python scripts/orchestrate.py --plan-only`; if it errors, fix the
  table and run it again.

Show the table and the plan-only output, then wait for a yes before writing it
into `plan.md`.
