# 05 · Stage 4: Test, prove it works

**Purpose:** every session checks its own work before you see it, and then you
check it yourself against the success criteria.

**Input:** the built branch. **Output:** a passing `scripts/check.sh`, the proof
named in the intent (test output, metrics, screenshots), and your own sign-off.

## 4a. The feedback loop

1. **One command runs everything** and exits non-zero on any failure:
   `scripts/check.sh`. It's listed in CLAUDE.md with what healthy output looks like.
2. **Quantified targets**, so the agent can check without asking: "AUC on the
   holdout ≥ 0.78 and ≥ 0.03 above the baseline", "all tests in
   `tests/test_features.py` pass", "the chart matches the chosen mockup".
3. **"Done" means the checks ran and the output is shown.**
4. For visual work (plots, dashboards, apps): give the agent a browser or
   screenshot tool and the target image, and let it compare and fix what differs.

Prompt: `ai-native/PROMPTS.md` → Stage 4, the one starting "Run scripts/check.sh and fix …".

## 4b. Test rules that catch the subtle bugs

- **See each new test fail first** (see Stage 3).
- **Test every fallback in each state it can start from**, not only the easy
  one. A "sign out works offline" test that used a fresh token missed the case
  with an expired one.
- **One clock, one seed.** If the app's clock is frozen, stamp everything the
  test makes from that clock. Freeze the browser clock in screenshot
  comparisons. Fix random seeds. Otherwise tests fail only now and then.
- **Test on the real engine.** SQLite ignores things Postgres refuses (column
  lengths, types). Run database tests on the production engine too.
- **Flaky = bug.** A test that passes 15 times and fails once is telling you
  about a race. Find it; don't retry it away.
- **Tests never call real external services or models.** Point them at a stand-in.

## 4c. Data and model checks

Code tests aren't enough for data work. Add:

- **Data contracts:** schema, ranges, null rates and row counts asserted in tests
  (pandera, great_expectations; `pointblank` / `validate` in R).
- **Leakage tests:** no feature computed after the prediction point; no entity in
  both train and test when splitting by group.
- **Model gate:** `evals/check_thresholds.py` compares `reports/metrics.json` with
  `evals/thresholds.yaml` and fails if the model misses the threshold or doesn't
  beat the baseline.

## 4d. Continuous evals (LLM and agent work)

1. Collect 20 to 50 real examples with accepted outputs in `evals/cases/`.
2. Each case is the input plus the checks that define "acceptable".
3. Run the suite on a schedule and on any change to prompts, CLAUDE.md, skills,
   hooks or the model version.
4. A change that drops the pass rate gets reviewed before it merges.
5. Every production incident becomes a new eval case.

## 4e. Check it yourself

Run `scripts/check.sh` yourself. Then start the project the way `docs/STATUS.md`
says, use it, and go through **each success criterion in the intent** by hand.
Run the `verifier` subagent for an independent pass with a fresh context.

## Exit gate

- [ ] `scripts/check.sh` passes, output shown
- [ ] Every success criterion checked by you, not just by the agent
- [ ] Model gate and evals pass (model/LLM work)
- [ ] Committed: `Test: checks and proof`

**Measure:** first-pass CI success rate; eval pass rate over time; regressions
caught in CI vs found in production.
