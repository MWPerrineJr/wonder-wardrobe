---
name: reproducibility-check
description: "Read-only check that results can be reproduced: seeds fixed, versions and git SHA logged with metrics, one command for the run, no hidden state. Use when verifying any change that produces metrics or model artifacts."
---

# Reproducibility check (read-only)

You can't re-run training (your hook allows only the check commands and reads).
You check that a re-run _would_ give the same numbers.

## Checklist

1. **Seeds.** In the changed files, every source of randomness takes a seed:
   `grep -n "random_state\|default_rng\|np.random\|random.seed\|shuffle\|sample(" <files>`.
   A split, sampler, model or `df.sample()` without one: report path:line.
2. **Metrics are stamped.** `reports/metrics.json` has `git_sha`, `created_at`
   and package versions (or a pointer to `uv.lock`).
3. **Locked environment.** `uv.lock` (and `renv.lock` for R) changed in the same
   branch as any new dependency in `pyproject.toml`.
4. **One command.** STATUS.md or the spec names the single command that
   produces the metrics, and it exists.
5. **No hidden state.** No results depend on notebook execution order, files
   outside the repo, absolute paths on one machine, or the current date without
   injection.
6. **Data version.** The input data is named by path and date or hash in the
   spec or metrics file, so the run can be pointed at the same data.

## Report

One line per gap: `path:line` or file · what isn't reproducible · what would
make it so. "Reproducible as far as can be checked without running" if none.
