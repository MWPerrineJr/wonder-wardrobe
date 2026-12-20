"""Retro report for the self-improvement loop (IMPROVE.md, "Retro").

Usage:
    uv run python scripts/improve_report.py

Reads:
    reports/sdlc_log.jsonl    one scorecard row per change (IMPROVE.md step 1)
    reports/agent_runs.jsonl  one row per builder (scripts/orchestrate.py)
    CLAUDE.md                 rules tagged (R<n>, added <change>, <YYYY-MM-DD>)

Prints trends, rules to sharpen or review, and a suggested team-sizing
constant. It only reports: you decide what changes, and make each change on
purpose. Exits 1 if a log row is malformed, so a bad row gets fixed, not ignored.
"""

from __future__ import annotations

import argparse
import importlib.util
import json
import re
import statistics
import sys
from pathlib import Path

REQUIRED = {
    "change": str,
    "date": str,
    "first_pass_check": bool,
    "rework_cycles": int,
    "review_important": int,
    "human_corrections": int,
    "rules_added": int,
    "repeat_mistakes": int,
}
# Metric -> True when a higher value is better.
TRENDS = {
    "first_pass_check": True,
    "rework_cycles": False,
    "review_important": False,
    "human_corrections": False,
    "repeat_mistakes": False,
}
RECENT = 5  # compare the last RECENT changes with everything before them
MIN_FOR_TREND = 6
QUIET_AFTER = 20  # changes without a recurrence before a rule is up for review
MIN_RUNS_TO_CALIBRATE = 10
RULE_TAG = re.compile(r"\((R\d+),\s*added\s+([^,()]+),\s*(\d{4}-\d{2}-\d{2})\)")


def load_jsonl(path: Path) -> tuple[list[dict], list[str]]:
    """Rows from a JSON-lines file, and a problem line for each bad one."""
    if not path.exists():
        return [], []
    rows, problems = [], []
    for number, line in enumerate(path.read_text().splitlines(), start=1):
        if not line.strip():
            continue
        try:
            rows.append(json.loads(line))
        except json.JSONDecodeError as error:
            problems.append(f"{path}:{number}: not JSON ({error.msg})")
    return rows, problems


def row_problems(row: dict) -> list[str]:
    """What's missing or the wrong type in one scorecard row."""
    problems = []
    for field, kind in REQUIRED.items():
        value = row.get(field)
        wrong = not isinstance(value, kind) or (kind is int and isinstance(value, bool))
        if wrong:
            problems.append(f"{field} should be {kind.__name__}")
    triggered = row.get("rules_triggered", [])
    if not isinstance(triggered, list):
        problems.append("rules_triggered should be a list of rule ids")
    return problems


def _mean(rows: list[dict], metric: str) -> float:
    return statistics.fmean(float(row[metric]) for row in rows)


def trend_lines(rows: list[dict]) -> list[str]:
    rows = sorted(rows, key=lambda row: row["date"])
    if not rows:
        return ["  No changes logged yet (IMPROVE.md loop 1 adds one per change)."]
    if len(rows) < MIN_FOR_TREND:
        lines = [f"  {len(rows)} change(s) logged; trends start at {MIN_FOR_TREND}."]
        return lines + [f"  {m:<18} {_mean(rows, m):6.2f}" for m in TRENDS]
    older, recent = rows[:-RECENT], rows[-RECENT:]
    lines = [f"  Last {RECENT} changes vs the {len(older)} before them:"]
    for metric, higher_is_better in TRENDS.items():
        before, now = _mean(older, metric), _mean(recent, metric)
        if abs(now - before) < 1e-9:
            verdict = "same"
        elif (now > before) == higher_is_better:
            verdict = "better"
        else:
            verdict = "worse"
        lines.append(f"  {metric:<18} {before:6.2f} -> {now:6.2f}  {verdict}")
    return lines


def rule_lines(claude_md: str, rows: list[dict]) -> list[str]:
    """Rules whose mistake came back (sharpen) or never did (review)."""
    lines = []
    for rule_id, change, added in RULE_TAG.findall(claude_md):
        later = [row for row in rows if row["date"] > added]
        hits = [
            row["change"] for row in later if rule_id in row.get("rules_triggered", [])
        ]
        if hits:
            lines.append(
                f"  SHARPEN {rule_id} (added {change.strip()}): its mistake came "
                f"back in {', '.join(hits)}. Say how to check, or make it a check."
            )
        elif len(later) >= QUIET_AFTER:
            lines.append(
                f"  REVIEW  {rule_id} (added {change.strip()}): quiet for "
                f"{len(later)} changes. Still needed, or caught by a check now?"
            )
    return lines or ["  No rule needs attention."]


def current_points_per_agent(root: Path) -> int | None:
    path = root / "scripts" / "orchestrate.py"
    if not path.exists():
        return None
    spec = importlib.util.spec_from_file_location("orchestrate", path)
    if not spec or not spec.loader:
        return None
    module = importlib.util.module_from_spec(spec)
    sys.modules["orchestrate"] = module
    spec.loader.exec_module(module)
    return getattr(module, "POINTS_PER_AGENT", None)


def _usable(runs: list[dict]) -> list[dict]:
    return [
        run
        for run in runs
        if run.get("success")
        and isinstance(run.get("points"), int)
        and isinstance(run.get("minutes"), (int, float))
    ]


def calibration_lines(runs: list[dict], current: int | None) -> list[str]:
    """Fit minutes = overhead + rate x points over builder runs.

    A builder is worth starting when the work it takes off the critical path
    (rate x points) is more than the overhead it adds (fresh context, merge,
    review), so the break-even size is overhead / rate.
    """
    usable = _usable(runs)
    if len(usable) < MIN_RUNS_TO_CALIBRATE:
        return [
            f"  {len(usable)} usable builder run(s); calibration starts at "
            f"{MIN_RUNS_TO_CALIBRATE}."
        ]
    points = [run["points"] for run in usable]
    minutes = [float(run["minutes"]) for run in usable]
    if len(set(points)) < 2:
        return ["  Every run had the same points, so there's no slope to fit yet."]
    fit = statistics.linear_regression(points, minutes)
    if fit.slope <= 0:
        return [f"  {fit.slope:.2f} minutes per point: no signal, keep the constant."]
    break_even = fit.intercept / fit.slope
    suggested = max(1, min(6, round(break_even)))
    lines = [
        f"  minutes ~ {fit.intercept:.1f} + {fit.slope:.1f} x points (n={len(usable)})",
        f"  A builder pays for its overhead at about {break_even:.1f} points.",
        f"  Suggested POINTS_PER_AGENT = {suggested} (current: {current}).",
    ]
    costs = [
        run["cost_usd"] / run["points"]
        for run in usable
        if isinstance(run.get("cost_usd"), (int, float))
    ]
    if costs:
        lines.append(f"  Cost per point: ${statistics.fmean(costs):.2f}")
    return lines


def report(root: Path) -> tuple[str, int]:
    rows, problems = load_jsonl(root / "reports" / "sdlc_log.jsonl")
    runs, run_problems = load_jsonl(root / "reports" / "agent_runs.jsonl")
    problems += run_problems
    good = []
    for row in rows:
        issues = row_problems(row)
        if issues:
            problems.append(f"{row.get('change', '?')}: {'; '.join(issues)}")
        else:
            good.append(row)
    claude_md = root / "CLAUDE.md"
    rules_text = claude_md.read_text() if claude_md.exists() else ""
    sections = [
        "== Scorecard",
        *trend_lines(good),
        "",
        "== Rules (CLAUDE.md)",
        *rule_lines(rules_text, good),
        "",
        "== Team sizing",
        *calibration_lines(runs, current_points_per_agent(root)),
        "",
        "== Upstream",
        "  Compare the rules and checks above with ~/short-cuts/AGENTS.md and the",
        "  template; propose any that aren't specific to this project.",
    ]
    if problems:
        sections += [
            "",
            "== Log problems (fix these rows)",
            *(f"  {p}" for p in problems),
        ]
    return "\n".join(sections), 1 if problems else 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--root", type=Path, default=Path("."), help="project root")
    args = parser.parse_args(argv)
    text, code = report(args.root)
    print(text)
    return code


if __name__ == "__main__":
    sys.exit(main())
