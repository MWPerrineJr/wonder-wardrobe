# Intent: <short name>

Branch: `<branch>` · Author: <name> (<role / stakeholder>) · Date: <YYYY-MM-DD> · Status: draft | accepted | closed
Source: idea | ticket <ID> | STATUS.md idea | monitoring alert <bands.yaml tier> | stakeholder request

## Problem

<What can't be done today, in plain words. Who feels it and how often. No solution here.>

## Proposed outcome

<What's different afterwards, as the user sees it. A metric or observable change where possible.>

## Decision this supports (data / model work)

<Who will act on the output, what they will do differently, and how often.>

## Problem type (data / model work)

prediction | causal / inference | descriptive / exploratory | generative / LLM

## Current baseline

<What happens today: a rule of thumb, an existing model, a manual process, or nothing.>

## Cost of being wrong (data / model work)

- False positive / overestimate: <consequence>
- False negative / underestimate: <consequence>

## Affected users, data and systems

<People, datasets, tables, APIs, pages, dashboards.>

## Constraints

<The rules the solution must keep: stack, privacy / PII, regulation, latency,
budget, deadline, explainability. "No new dependencies unless the plan makes the case for one.">

- <constraint>

## Not in this change

<The tempting neighbours you're leaving out.>

- <item>

## Success criteria

<Numbered. Each one checkable by a command, a test, a metric or a look.>

1. `scripts/check.sh` passes.
2. <A test proves that …>
3. <Metric ≥ threshold on the holdout, and ≥ X above the baseline.>
4. <Screenshots of … saved in docs/changes/<branch>/.>

## Open questions

- <question>

## Decisions

<!-- Filled in when nobody could answer a question in time (for example a cloud
agent): the choice made, and why. -->
