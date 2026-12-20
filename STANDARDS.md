# Coding standards

<!-- Rewrite this file in your own words. The agent never edits it; it may only
suggest changes. REVIEW.md checks every change against it. -->

## What good looks like

- Clear, consistent names. Code a teammate can read without the chat history.
- Simple over clever. Build for today's requirements; add flexibility when there's
  a concrete need, not a speculative one.
- Each function does one thing. Split it when that makes it clearer. Complexity
  stays at or under 15 (enforced).
- Comments explain _why_: intent, constraints, non-obvious decisions. The code
  explains _how_.
- Validate data at the boundaries: user input, API requests, files, external
  services, raw data loads.
- Handle errors where they can be understood, reported or recovered from. An
  error a retry can't fix never says "try again".
- Tests check observable behaviour and important edge cases, not implementation
  details.
- Security at the right layer: authentication and authorization on the server,
  secrets out of code, sensitive data out of logs.
- Keep changes focused and consistent with the surrounding code.

## What I won't accept

- Dead or commented-out code.
- A weakened check, lowered threshold, disabled rule or skipped test without a
  reason I've agreed to.
- New dependencies without a case for them in the plan.
- Hand-rolling what a mature, popular library already does well.
- Anything fit on data outside the training fold, or a metric without its baseline.

## Python

- PEP 8 via `ruff format` and `ruff check`. Type hints on public functions; `ty`
  passes.
- Run everything with `uv run`; dependencies through `uv add`.
- Reusable code in `src/<pkg>/`; notebooks for exploration only, numbered
  `NN_topic.ipynb`, with logic moved into the package once it's reused.
- Paths via `pathlib`; configuration from the environment, not hard-coded.
- Fixed seeds; metrics written to `reports/metrics.json` with the git SHA.

## R

- tidyverse style via `styler`; `renv` for dependencies; `testthat` for tests.
- Functions in `R/`, analysis in Quarto or R Markdown.

## When I deviate

Say why in the change description or review. Add a code comment only when the
reason needs to live with the code.
