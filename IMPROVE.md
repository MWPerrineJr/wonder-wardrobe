# Improve the harness

Three loops make the project better over time. The agent proposes; you decide.
Nothing in them may weaken a check, lower a threshold, skip a test or edit
`STANDARDS.md` (suggest those changes to the person instead).

## 1. Every change (at Deploy, after the review fixes, before the merge)

If the change goes through more than one review, run this after each round's fixes.
Several rounds give one combined line in `reports/sdlc_log.jsonl`, added after
the last round, so the change counts once in the averages; the lessons (steps
2–6) are written after each round.

1. **Score the change.** Append one line to `reports/sdlc_log.jsonl`
   (create it if it's missing; it's committed with the change):
   ```json
   {
     "change": "<branch>",
     "date": "YYYY-MM-DD",
     "first_pass_check": false,
     "rework_cycles": 2,
     "review_important": 1,
     "human_corrections": 3,
     "rules_added": 1,
     "repeat_mistakes": 0,
     "rules_triggered": ["R2"],
     "points": 7,
     "builders": 2,
     "cost_usd": null,
     "minutes": null
   }
   ```
   - `first_pass_check`: `scripts/check.sh` passed the first time it ran after the build.
   - `rework_cycles`: times the build went back for fixes (failed checks, review rounds).
     A CI rerun for a fault on the runner, where no test ran, isn't one.
   - `review_important`: Important findings across all reviews.
   - `human_corrections`: times the person corrected the agent (chat and doc history).
   - `repeat_mistakes`: mistakes already on "Seen once" or covered by a rule.
   - `rules_triggered`: ids of rules whose mistake happened anyway.
   - `points`, `builders`: from the Work packages table and the team plan (0 builders if solo).
     Show the line to the person before adding it. Count; don't estimate. Unknown is `null`.
2. Look at what went wrong on this change. Sources:
   - the review's findings, and any second reviewer's;
   - what the person corrected, in the conversation and in the history of the
     change's documents (`git log -p main.. -- docs/changes/<branch>/`);
   - what the checks, hooks and CI caught;
   - what the by-hand check and any screenshots found;
   - the "Seen once" list in `docs/STATUS.md`, which holds mistakes from earlier changes.
3. For a mistake that has happened twice, in this change or across changes, add
   the correction to CLAUDE.md or REVIEW.md, or suggest a change to STANDARDS.md
   for the person to make. **If a tool can catch it, add it to the checks
   instead.** Take it off the "Seen once" list. Tag every new rule with the next
   free id: `(R<n>, added <branch>, <YYYY-MM-DD>)`. `docs/spec.md` also numbers
   its requirements `R<n>`, so a rule id can read like a spec requirement
   (rule R19 vs spec R19). Until `scripts/improve_report.py` uses its own
   prefix (a change of its own), write rule ids in `rules_triggered` only
   when they come from CLAUDE.md or REVIEW.md tags, never from the spec.
4. Add each mistake that has happened only once to "Seen once" in
   `docs/STATUS.md`, with the change's name and the lesson in one line.
5. Look at the rules in `rules_triggered`. A rule that didn't stop its mistake
   needs to say _how to check_, more specifically, or become a check. Don't
   repeat it louder.
6. Remove anything out of date, including rules that no longer match how changes
   are made. Keep CLAUDE.md under a page.
7. Improve this file, so that the next round makes a better change. Keep this as
   the last step of the loop.

## 2. Retro (every 10 changes, or monthly)

1. Run `uv run python scripts/improve_report.py`. It prints:
   - **Scorecard trends:** the last 5 changes against the ones before them.
   - **Rules:** SHARPEN for a rule whose mistake came back, REVIEW for one that
     has been quiet for 20 changes (still needed, or caught by a check now?).
   - **Team sizing:** a fit of builder minutes on points from
     `reports/agent_runs.jsonl`, and a suggested `POINTS_PER_AGENT`.
     It exits 1 on a malformed log row: fix the row.
2. Act on what's worse or flagged, as its own change if it touches code:
   - A metric getting worse: find the stage it comes from and tighten that
     stage's prompt, rule or check.
   - A sizing suggestion that holds across two retros: change the constant in
     `scripts/orchestrate.py` and the expected values in `tests/test_orchestrate.py`
     together.
3. Commit: `Maintain: retro`.

## 3. Upstream (at the retro, and when a project ends)

A rule or check that isn't specific to this project, or that two projects have
both had to add, belongs in the template or the global rules. Write the proposed
change as a diff against `~/short-cuts/templates/ai-native-project/` or
`~/short-cuts/AGENTS.md` and give it to the person to apply there.
