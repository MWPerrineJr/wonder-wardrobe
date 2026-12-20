# 06 · Stage 5: Deploy, review, improve, merge, release

**Purpose:** an independent review against your policy, fixes, a better harness,
then a merge and release behind gates.

**Input:** a green branch. **Output:** review fixes, harness improvements, the
merge into `main`, and a release with a known rollback.

## 5a. Review against REVIEW.md

`REVIEW.md` is your judgment about what matters in this project; you write it.
It defines the passes (bugs, data and statistical validity, security and privacy,
matches spec and plan, described by spec, follows STANDARDS.md), what counts as
**Important** (must fix before merge) and caps **Nits** at five.

1. `/clear`, then run the review. Use the `reviewer` subagent, which a hook
   keeps read-only, so it can only report.
   Prompt: `ai-native/PROMPTS.md` → Stage 5, the one starting "Use the reviewer subagent …".
2. For higher-risk changes, get a **second, independent review** (another
   model, Codex, the Claude GitHub app, or `claude-code-action` in CI). Findings
   inform you; they never approve.
3. Ask the agent to fix the Important findings, then **spot-check the fixes
   yourself**. Run `scripts/check.sh` again.
4. Commit: `Deploy: review fixes`.

## 5b. Improve the harness

In the same session, before the merge:

Prompt: `ai-native/PROMPTS.md` → Stage 5, the one starting "Follow IMPROVE.md for this …".

It looks at what went wrong (review findings, your corrections, what the checks
caught) and turns any repeated mistake into a rule or a check. Commit:
`Deploy: harness improved`.

## 5c. Pull request, CI, then "would you merge it?"

Push the branch and open a pull request. Run these yourself, or approve the
agent's prompts for them:

```bash
git push -u origin <branch>
gh pr create --base main --fill
```

CI runs on every push and its result shows on the PR. CI runs on Linux, so it
can fail on something your machine doesn't show. If it fails, paste the error and ask for the root
cause, not a workaround:

Prompt: `ai-native/PROMPTS.md` → Stage 5, the one starting "The CI run failed …".

Then read the diff on the PR page and, before merging, ask yourself:

- Does it meet every success criterion, checked by me?
- Are spec.md and the code saying the same thing?
- Did I read the riskiest part of the diff myself?
- Do I understand it well enough to debug it at 2am?
- Do I know how to roll it back?

If yes, merge the PR yourself (the agent is denied `gh pr merge`). Use a merge
commit, not squash, so the gate commits (`Plan:`, `Design:`, `Build:` …) stay in
the history:

```bash
gh pr merge <branch> --merge --delete-branch   # or the Merge button on the PR
git checkout main && git pull && git branch -d <branch>
```

## 5d. Approval gates and release

- List the approvals that must survive (deploy to production, pushing a model to
  a registry, writing to a shared database) and express each as a `PreToolUse`
  hook that blocks with a clear reason and says how to get approval.
- Write steps go through PRs only; the agent never pushes to `main`.
- Tier autonomy by environment: dev deploys freely, staging is semi-gated,
  production needs your explicit approval.
- Secrets live in the host's settings (Render, HF Spaces, GitHub secrets), never
  in the repo. CI needs none to run the checks.
- Rehearse rollback (previous model version, previous release) until it's one command.
- Update the model card, README or changelog.

## Exit gate

- [ ] No open Important findings; fixes spot-checked
- [ ] IMPROVE.md run
- [ ] CI green
- [ ] PR merged by you; `main` pulled; branch deleted
- [ ] Released behind its gate; rollback known

**Measure:** time to first review; defects caught before merge vs after; DORA
metrics if it ships continuously.
