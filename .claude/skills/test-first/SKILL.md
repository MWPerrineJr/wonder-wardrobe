---
name: test-first
description: "Write each Proof test first, see it fail for the right reason, then write the code; one clock, one seed, no real services or models. Use for every plan step that adds or changes behaviour."
---

# Test first

## For each plan step

1. **Find the Proof.** In `plan.md`'s Proof section, the test(s) for this step.
   If the step has none, say so under Deviations; don't invent the criterion.
2. **Write the test.** One behaviour per test, named for it
   (`test_<unit>_<behaviour>_<condition>`). Assert on the outcome, not on
   internals.
3. **Run it and watch it fail:** `uv run pytest <file>::<test> -q`.
   It must fail **for the right reason**: an assertion about the missing
   behaviour, not an ImportError, a typo or a fixture error. Fix the test until
   the failure says what's missing.
4. **Write the least code** that makes it pass. Run it again: pass.
5. **Run the rest:** `uv run pytest -q`, then `scripts/check.sh --quick`.

## Rules for every test

- **One clock:** freeze time (`freezegun` / a `now` parameter); never call
  `datetime.now()` inside the code under test without a way to inject it.
- **One seed:** pass `random_state` / `np.random.default_rng(seed)` explicitly.
- **No real services or models:** fake HTTP, databases and LLM calls with a stub
  that returns a fixed answer. Tests never need keys or the network.
- **No `data/`:** build small inputs in the test or a fixture. Worktrees don't
  have `data/`.
- **Every fallback the spec states** gets a test, from each state it can start in.
- Slow (> a few seconds) or end-to-end tests get `@pytest.mark.slow` / `e2e`.

## Never

Skip, delete, loosen or `xfail` a test to make it pass, or edit a test while
`.claude/LOCK_TESTS` exists. If a test is wrong, say why and ask.
