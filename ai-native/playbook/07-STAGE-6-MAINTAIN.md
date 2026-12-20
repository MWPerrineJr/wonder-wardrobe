# 07 · Stage 6: Maintain, close the loop

**Purpose:** keep the record true, notice what's missing or wrong, and feed it
back in as the next intent, without you having to notice everything first.

**Input:** the merged project, running. **Output:** an up-to-date `docs/STATUS.md`,
monitoring that raises its own alerts, `ai-native/lessons/`, and new intents.

## 6a. Use it like a real user

After every merge, run the project the way `docs/STATUS.md` says and use it as
its user would: score a new batch, open the dashboard, follow the main workflow
end to end. Note what's missing or wrong, then:

Prompt: `ai-native/PROMPTS.md` → Stage 6, the one starting "Here's what I noticed …".

Commit: `Maintain: ideas for later`. Each line is a candidate intent for Stage 1.

## 6b. Keep the record true

- `docs/STATUS.md` is updated when a piece of work finishes. Then reread that
  work's lines in `plan.md` and `STATUS.md` and fix what went stale: "to do"
  wording, counts, test totals.
- `docs/spec.md` on `main` describes the project as it is. If you find a gap
  between spec and code, it's a bug in one of them: open a change for it.
- Old change folders stay as history. Nobody edits them.

## 6c. Monitoring (anything that runs in production)

1. Pick one metric with a stable baseline: prediction drift (PSI), live accuracy
   once labels arrive, data volume or null rate, LLM eval pass rate, latency or
   cost per request.
2. Detection stays **deterministic**: `monitoring/detect.py` computes a rolling
   mean and standard deviation and applies tiered bands from
   `monitoring/bands.yaml`. No model decides that there is a problem.
3. Response tiers: 1σ log only; 2σ invoke Claude read-only to diagnose; 3σ Claude
   may propose a fix as a PR or trigger a pre-approved runbook (for example roll
   back to the previous model).
4. Claude writes its diagnosis as a new intent (Stage 1 format), so it re-enters
   the loop.
5. You triage: fix now, schedule or dismiss. Dismissals tune the bands.

## 6d. Lessons

When something surprising happens (an incident, a result that didn't hold up),
write `ai-native/lessons/YYYY-MM-DD-short-name.md` from the template, and add the guard
that stops it recurring: a test, an eval case, a hook or a CLAUDE.md line.

## Exit gate

- [ ] STATUS.md current; ideas for later recorded
- [ ] Monitoring running with a named triage owner (production work)
- [ ] Incidents written up in `ai-native/lessons/` with a guard added
- [ ] Committed: `Maintain: …`

**Measure:** time from breach to intent in the queue; share of findings that
become merged fixes; repeat incidents of the same class.
