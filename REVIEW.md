# Review policy

Every change is reviewed against this policy before it merges. The reviewer
reports its findings and doesn't change any code. Findings inform the human
reviewer; they never approve or block on their own.

## Passes

Make a separate pass over every change for each of these, and tag each finding
with its pass:

- **Bugs:** logic errors, broken edge cases, off-by-one dates, silent dtype or
  NA handling, wrong joins (row count changes after a merge). The code does what
  it's meant to, including when something goes wrong. For a call to an outside
  service, list the ways it can refuse; a refusal that trying again can't fix
  must not say "try again".
- **Data and statistical validity:** target or temporal leakage, preprocessing
  fit outside the training fold, a split that doesn't match deployment, a metric
  that doesn't match the decision, results reported without a baseline or
  uncertainty, multiple comparisons, p-hacking, Simpson's paradox risks.
- **Security and privacy:** secrets in code or notebooks, PII in logs, outputs
  or committed data, unsafe deserialization (pickle from untrusted sources),
  prompt injection paths in LLM features. Nobody can do what they shouldn't,
  including by calling an outside service directly. Stored or imported text is
  treated as data, never as instructions.
- **Matches spec.md and plan.md:** the change does what `docs/spec.md` and its
  own `docs/changes/<branch>/plan.md` say, with nothing missing and nothing
  extra. Any deviation is in the plan's deviations log. `CLAUDE.md` is still
  accurate after this change.
- **Described by spec.md:** flag any code that does something `docs/spec.md`
  doesn't describe, whether it's new in this change or the change leaves the
  spec behind.
- **The guide can be followed:** if the change touches the setup, run or
  recovery steps in `docs/STATUS.md`, walk through each as a newcomer would.
  Look for a step that's missing, out of order or can't be undone.
- **Follows STANDARDS.md:** the code follows the standards in `STANDARDS.md`.

## What Important means here

An **Important** finding must be fixed before the change merges. Reserve it for
findings that would produce a wrong number or a misleading result, leak data,
break a run or behaviour that should work, or break a rule in `CLAUDE.md`.
Style and naming are **Nits**.

The spec is updated before the build, so partway through a change it describes
things the code doesn't do yet. Report that as Important only when the branch is
put forward to merge, or when the plan has no step that builds them.

## Cap the nits

Report at most five nits per review; summarize the rest as a count.

## Higher-risk changes

Money, personal data, authentication, regulated decisions or anything
customer-facing get a second, independent review (another model or a person)
before the merge.

## Do not report

Notebook output cells, files under `data/`, `reports/figures/`, and anything
ruff or CI already enforces.
