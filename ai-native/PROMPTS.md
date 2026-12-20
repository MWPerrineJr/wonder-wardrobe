# Prompt library

Every prompt the loop uses, by stage. Replace `<branch>` with the change's branch
name and the other `<…>` placeholders. Start a fresh session (`/clear`) where it
says so. Details for each stage are in `ai-native/playbook/`.

## Setup (once)

```text
Read the repo and draft CLAUDE.md as a short index: one-line purpose, the
reading order (docs/spec.md first, then only the current branch's folder in
docs/changes/), the commands with what healthy output looks like, the layout
and the conventions. Keep it under a page. Don't import long files.
```

```text
Point to STANDARDS.md from CLAUDE.md, and make sure REVIEW.md checks changes
against it. Don't change STANDARDS.md.
```

```text
Run scripts/check.sh and fix what it finds, without weakening any rule. If a
rule doesn't suit this project, ask me first. Show me the output.
```

```text
Test each hook in .claude/settings.json and .pre-commit-config.yaml, and tell
me how you tested it. If one doesn't work in this environment, tell me.
```

## Stage 1: Plan

```text
Read docs/spec.md, then docs/changes/<branch>/intent.md. Interview me about
anything unclear or missing: scope, users, constraints and what success looks
like. Ask at most <3> questions. Then update intent.md with my answers.
```

From rough notes:

```text
Here are my notes for a change: <notes>. Read docs/spec.md and draft
docs/changes/<branch>/intent.md from docs/changes/_template/intent.md. Then
interview me about anything unclear, at most <5> questions, and update it.
```

## Stage 2: Design

```text
Read docs/changes/<branch>/intent.md and update docs/spec.md so it describes
the project with this change, as it will be once the change is merged. Apply
the skills available to you. List any concerns at the top of your reply,
especially <leakage risks, data you can't verify, conflicting goals>. Don't
change any code.
```

First change of a new project:

```text
Read docs/changes/<branch>/intent.md and write docs/spec.md from the template,
describing the project as it will be once this change is merged. Apply the
skills available to you. List any concerns at the top.
```

Mockups (UI work):

```text
Make three different mockups of <screens> as HTML files in docs/mockups/,
following docs/spec.md and the brand skill. Take a screenshot of each with
Playwright and save it beside the HTML.
```

```text
I chose mockup <x> because <reasons>. Record the choice and the reasons in
docs/spec.md.
```

## Stage 3: Build

```text
Read docs/changes/<branch>/intent.md and docs/spec.md and write
docs/changes/<branch>/plan.md with four sections: Files that change, Order of
work, Risks and Proof. Order the work in phases. Proof lists the unit and
end-to-end tests, and maps each success criterion to the test that proves it.
Don't write any code yet.
```

Questioning the plan (pick some):

```text
What could this plan break? Which step is riskiest, and why is it where it is?
What did you decide against? Which success criterion has no test? Where could
leakage creep in? Revise the plan with the answers.
```

After `/clear`:

```text
Implement docs/changes/<branch>/plan.md, following its order of work. Write the
tests in its Proof section and run them as you go. Leave the commits to me.
```

One phase per session (smaller models, long builds):

```text
Implement phase <N> of docs/changes/<branch>/plan.md only. Write its tests and
run them. Mark the phase Done in the plan only if everything it describes
exists. Leave the commits to me.
```

Bug fix:

```text
Reproduce this bug as a failing test: <description>. Run it and confirm it fails
for the right reason. Don't fix anything yet.
```

Then `touch .claude/LOCK_TESTS`, and:

```text
Make the failing test pass by changing the code. The tests are locked.
```

## Stage 4: Test

```text
Run scripts/check.sh and fix failures until it passes, without weakening any
rule. Then produce the proof in the intent's success criteria and show me the
output.
```

```text
Start the app, use Playwright to compare it with the chosen mockup, and fix what
differs. Show me the screenshots.
```

```text
Use the verifier subagent to check this branch against its plan.
```

## Stage 5: Deploy

After `/clear`:

```text
Use the reviewer subagent to review this branch against main with REVIEW.md.
Report only, skip style.
```

```text
Fix the Important findings. Run scripts/check.sh. Leave the commits to me.
```

```text
Follow IMPROVE.md for this change. Leave the commits to me.
```

```text
The CI run failed with this error: <paste>. Find the root cause, fix it and run
scripts/check.sh. Leave the commits to me.
```

## Stage 6: Maintain

```text
Here's what I noticed using it: <notes>. Add these to docs/STATUS.md under Ideas
for later, one line each.
```

```text
Write up this incident as ai-native/lessons/<YYYY-MM-DD-name>.md from the template in
ai-native/lessons/README.md, and add the guard that stops it recurring.
```

Retro (every 10 changes or monthly, IMPROVE.md loop 2):

```text
Run uv run python scripts/improve_report.py and follow IMPROVE.md loop 2. For
each SHARPEN or REVIEW rule and each metric getting worse, propose one specific
change and how it would be checked. Don't make any change yet. Then draft the
Upstream proposals as diffs. Leave the commits to me.
```

## Scaling up

Multi-agent build (in `claude --agent orchestrator`, after `Build: plan`):

```text
Fill the Work packages table in docs/changes/<branch>/plan.md from its Order of
work and show it to me before writing it. Then run the team plan and wait for my
yes before starting any builder.
```

Prepare main:

```text
Read the intents in docs/changes/<a>/, <b>/ and <c>/ with docs/spec.md. List
what two or more of them would each build or change in shared code. Don't change
anything yet.
```

```text
<Your decisions on the list.> Make those shared changes once, on this branch,
with tests, and update docs/spec.md. Run scripts/check.sh. Leave the commits to me.
```

Merging:

```text
Merge main into this branch and resolve the conflicts, keeping both features'
behaviour. Then run scripts/check.sh and fix what breaks, including problems git
didn't show. Leave the commits to me.
```

```text
Review everything merged since the tag before-<release> against REVIEW.md,
looking for problems where the features meet. Report only.
```

Refactor:

```text
Before we refactor <area>, write characterization tests for what it does today:
<outputs, totals, numbering, files it writes>. Change only test files. Run
scripts/check.sh when you're done. Leave the commits to me.
```

```text
Refactor <area> so <goal>. Change nothing else. Work in small steps and run the
characterization tests after each one, keeping every one passing without changing
it. Update the spec to match. Run scripts/check.sh when you're done. Leave the
commits to me.
```

Untrusted text check (AI features):

```text
Add a test: a stored <note> says "<hostile instruction>". Ask the AI feature
about that record and assert that nothing changes and no write is proposed.
```
