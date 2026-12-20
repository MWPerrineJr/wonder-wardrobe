"""Size and run a team of builder agents for one change (multi-agent Build).

Usage:
    uv run python scripts/orchestrate.py --plan-only       # print the team plan
    uv run python scripts/orchestrate.py                   # run it (Agent SDK)
    uv run python scripts/orchestrate.py --prepare w1b1    # make a builder's worktree
    uv run python scripts/orchestrate.py --finish w1b1     # check, merge, clean up

Reads the "Work packages" table in docs/changes/<branch>/plan.md. The team size
is computed here, not by a model, so the Claude Code orchestrator agent and the
SDK runner always agree. The constants below are calibrated by
scripts/improve_report.py: change them on purpose, in their own change, and
update tests/test_orchestrate.py with them.

Builder branches are temporary: --finish commits the builder's work on its own
branch, refuses the merge if it touched a file outside its package, merges it
into the change branch and runs the quick check. Nothing here touches main.
"""

from __future__ import annotations

import argparse
import asyncio
import fnmatch
import importlib
import json
import math
import re
import subprocess
import sys
import time
from dataclasses import dataclass
from pathlib import Path

POINTS = {"S": 1, "M": 2, "L": 3}
POINTS_PER_AGENT = 3  # one builder per this many points in a wave
MAX_BUILDERS = 3  # per wave; more than you can review is waste
SOLO_MAX_POINTS = 3  # a change this small is built by one agent
BUILDER_BUDGET_USD = 5.0
BUILDER_MAX_TURNS = 80
PROTECTED_BRANCHES = {"main", "master"}
NONE_CELLS = {"", "-", "–", "—", "none", "n/a"}
RUN_LOG = Path("reports/agent_runs.jsonl")
WORKTREES = Path(".claude/worktrees")
PACKAGE_FILE = Path(".claude/PACKAGE")
BUILDER_BRANCH = re.compile(r"--w\d+b\d+$")


class PlanError(ValueError):
    """The work packages can't be run as written."""


@dataclass(frozen=True)
class Package:
    id: str
    owns: tuple[str, ...]
    depends_on: tuple[str, ...]
    size: str
    skill: str = ""

    @property
    def points(self) -> int:
        return POINTS[self.size]


# --- Reading the plan -------------------------------------------------------


def _section(text: str, heading: str) -> str:
    text = re.sub(r"<!--.*?-->", "", text, flags=re.S)
    pattern = rf"^##\s+{re.escape(heading)}\s*$(.*?)(?=^##\s|\Z)"
    match = re.search(pattern, text, re.M | re.S)
    return match.group(1) if match else ""


def _cell_list(cell: str) -> tuple[str, ...]:
    ticked = re.findall(r"`([^`]+)`", cell)
    items = ticked or [part.strip() for part in cell.split(",")]
    return tuple(item for item in items if item.lower() not in NONE_CELLS)


def _is_data_row(cells: list[str]) -> bool:
    first = cells[0].lower()
    if len(cells) < 4 or first in NONE_CELLS or first == "id":
        return False
    return not set(first) <= set(":-")


def parse_packages(plan_text: str) -> list[Package]:
    """Read the Work packages table in plan.md. No rows means a solo build."""
    packages = []
    for line in _section(plan_text, "Work packages").splitlines():
        if not line.strip().startswith("|"):
            continue
        cells = [cell.strip() for cell in line.strip().strip("|").split("|")]
        if not _is_data_row(cells):
            continue
        size = cells[3].upper()[:1]
        if size not in POINTS:
            raise PlanError(f"{cells[0]}: size must be S, M or L, not {cells[3]!r}")
        skill = cells[4].strip("`") if len(cells) > 4 else ""
        if skill.lower() in NONE_CELLS:
            skill = ""
        packages.append(
            Package(cells[0], _cell_list(cells[1]), _cell_list(cells[2]), size, skill)
        )
    return packages


def validate(packages: list[Package]) -> None:
    """Refuse a plan that parallel builders would trip over."""
    ids = [p.id for p in packages]
    dupes = sorted({i for i in ids if ids.count(i) > 1})
    if dupes:
        raise PlanError(f"duplicate package ids: {', '.join(dupes)}")
    for p in packages:
        unknown = [d for d in p.depends_on if d not in ids]
        if unknown:
            raise PlanError(
                f"{p.id} depends on unknown package(s): {', '.join(unknown)}"
            )
        if not p.owns:
            raise PlanError(f"{p.id} owns no files")
    owners: dict[str, list[str]] = {}
    for p in packages:
        for path in p.owns:
            owners.setdefault(path, []).append(p.id)
    shared = sorted((path, who) for path, who in owners.items() if len(who) > 1)
    if shared:
        detail = "; ".join(f"{path} ({', '.join(who)})" for path, who in shared)
        raise PlanError(
            f"files owned by more than one package: {detail}. Move each into a "
            "prepare package that the others depend on."
        )


# --- Sizing the team --------------------------------------------------------


def waves(packages: list[Package]) -> list[list[Package]]:
    """Group packages into waves: each wave depends only on earlier ones."""
    remaining = {p.id: p for p in packages}
    done: set[str] = set()
    result = []
    while remaining:
        ready = [p for p in remaining.values() if set(p.depends_on) <= done]
        if not ready:
            raise PlanError(f"dependency cycle among: {', '.join(sorted(remaining))}")
        ready.sort(key=lambda p: p.id)
        result.append(ready)
        for p in ready:
            done.add(p.id)
            del remaining[p.id]
    return result


def builders_for(wave: list[Package], points_per_agent: int, max_builders: int) -> int:
    """One builder per `points_per_agent` points, capped, never idle."""
    points = sum(p.points for p in wave)
    return max(1, min(len(wave), max_builders, math.ceil(points / points_per_agent)))


def assign(wave: list[Package], count: int) -> list[list[Package]]:
    """Spread packages over builders, largest first, to even out their load."""
    bins: list[list[Package]] = [[] for _ in range(count)]
    for p in sorted(wave, key=lambda p: (-p.points, p.id)):
        target = min(range(count), key=lambda i: (sum(q.points for q in bins[i]), i))
        bins[target].append(p)
    return [b for b in bins if b]


def _builder(name: str, group: list[Package]) -> dict:
    return {
        "name": name,
        "packages": [p.id for p in group],
        "points": sum(p.points for p in group),
        "owns": [path for p in group for path in p.owns],
        "skills": sorted({p.skill for p in group if p.skill}),
    }


def team_plan(
    packages: list[Package],
    points_per_agent: int = POINTS_PER_AGENT,
    max_builders: int = MAX_BUILDERS,
    solo_max_points: int = SOLO_MAX_POINTS,
) -> dict:
    """The team for this change: solo, or builders per wave."""
    validate(packages)
    total = sum(p.points for p in packages)
    solo = len(packages) <= 1 or total <= solo_max_points
    plan_waves = []
    peak = 0
    for number, wave in enumerate(waves(packages), start=1):
        count = 1 if solo else builders_for(wave, points_per_agent, max_builders)
        groups = assign(wave, count)
        builders = [_builder(f"w{number}b{i}", g) for i, g in enumerate(groups, 1)]
        plan_waves.append({"wave": number, "builders": builders})
        peak = max(peak, len(builders))
    if solo:
        why = (
            f"{len(packages)} package(s), {total} point(s): at or under the solo "
            f"limit of {solo_max_points}, so one agent builds it."
        )
    else:
        why = (
            f"One builder per {points_per_agent} points in each wave, at most "
            f"{max_builders}, never more than the wave's packages."
        )
    return {
        "mode": "solo" if solo else "team",
        "packages": len(packages),
        "total_points": total,
        "peak_builders": 0 if solo else peak,
        "rationale": why,
        "waves": plan_waves,
    }


# --- Ownership --------------------------------------------------------------


def owns_path(rel: str, owns: list[str]) -> bool:
    """True if `rel` (relative to the worktree) is one of the owned paths."""
    for pattern in owns:
        if rel == pattern or fnmatch.fnmatch(rel, pattern):
            return True
        if pattern.endswith("/") and rel.startswith(pattern):
            return True
    return False


def outside_package(changed: list[str], owns: list[str]) -> list[str]:
    return [path for path in changed if path and not owns_path(path, owns)]


def find_package_root(path: Path) -> Path | None:
    for directory in [path.parent, *path.parent.parents]:
        if (directory / PACKAGE_FILE).is_file():
            return directory
    return None


def ownership_error(file_path: str, cwd: str | None = None) -> str | None:
    """Why a builder may not edit this file, or None if it may."""
    path = Path(file_path)
    if not path.is_absolute():
        path = Path(cwd or ".") / path
    path = path.resolve()
    root = find_package_root(path)
    if root is None:
        return (
            "Blocked: a builder edits only inside its own worktree, and no "
            ".claude/PACKAGE was found above this file."
        )
    rel = path.relative_to(root).as_posix()
    if rel == PACKAGE_FILE.as_posix():
        return "Blocked: a builder can't change its own package."
    text = (root / PACKAGE_FILE).read_text()
    owns = [line.strip() for line in text.splitlines() if line.strip()]
    if owns_path(rel, owns):
        return None
    return (
        f"Blocked: {rel} isn't in this builder's package ({', '.join(owns)}). "
        "Don't edit it; list it under 'Needs from others' in your report."
    )


def hook_owned() -> int:
    """PreToolUse hook entry point (claude/hooks/owned-paths.sh)."""
    data = json.load(sys.stdin)
    tool_input = data.get("tool_input", {})
    path = tool_input.get("file_path") or tool_input.get("notebook_path") or ""
    error = ownership_error(path, data.get("cwd")) if path else None
    if error:
        print(error, file=sys.stderr)
        return 2
    return 0


# --- Git and worktrees ------------------------------------------------------


def git(*args: str, cwd: str | Path | None = None) -> str:
    done = subprocess.run(["git", *args], cwd=cwd, capture_output=True, text=True)
    if done.returncode != 0:
        raise RuntimeError(f"git {' '.join(args)} failed: {done.stderr.strip()}")
    return done.stdout.strip()


def change_branch() -> str:
    branch = git("branch", "--show-current")
    if not branch or branch in PROTECTED_BRANCHES or BUILDER_BRANCH.search(branch):
        raise RuntimeError(
            f"run this on the change branch, not {branch or 'a detached HEAD'}"
        )
    return branch


def load_team(branch: str, plan_path: Path | None = None) -> dict:
    path = plan_path or Path("docs/changes") / branch / "plan.md"
    team = team_plan(parse_packages(path.read_text()))
    team["plan"] = str(path)
    return team


def find_builder(team: dict, name: str) -> dict:
    for wave in team["waves"]:
        for builder in wave["builders"]:
            if builder["name"] == name:
                return builder
    raise RuntimeError(f"no builder named {name} in the team plan")


def _paths(branch: str, name: str) -> tuple[Path, str]:
    worktree = (WORKTREES / f"{branch.replace('/', '-')}--{name}").resolve()
    return worktree, f"{branch}--{name}"


def _now() -> str:
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())


def setup_command(root: Path = Path(".")) -> str:
    """The command that installs dependencies in a fresh worktree."""
    if (root / "bun.lock").exists() or (root / "bun.lockb").exists():
        return "bun install"
    return "uv sync"


def brief(builder: dict, worktree: Path, branch: str) -> str:
    """The task message every builder gets, in both runtimes."""
    owns = "\n".join(f"- {path}" for path in builder["owns"])
    skills = ", ".join(builder["skills"]) or "none"
    return (
        f"You are builder {builder['name']} for change `{branch}`.\n"
        f"Worktree (work only here; cd into it for every command): {worktree}\n"
        f"Packages: {', '.join(builder['packages'])} ({builder['points']} points)\n"
        f"You own these files and may edit only them:\n{owns}\n"
        f"Skills to load first: {skills}\n"
        f"Steps and Proof tests: docs/changes/{branch}/plan.md, for your "
        "packages only.\n"
        f"Start with `{setup_command()}` in the worktree. Don't commit: the orchestrator "
        "does. End with the report format in your instructions."
    )


def prepare(name: str) -> dict:
    """Make a builder's worktree from the last commit and record its package."""
    branch = change_branch()
    dirty = git("status", "--porcelain", "-uno", "--", ".", f":(exclude){RUN_LOG}")
    if dirty:
        raise RuntimeError(
            "commit plan.md and any other work first (Build: plan): builders "
            "start from the last commit"
        )
    builder = find_builder(load_team(branch), name)
    worktree, builder_branch = _paths(branch, name)
    git("worktree", "add", str(worktree), "-b", builder_branch)
    package_file = worktree / PACKAGE_FILE
    package_file.parent.mkdir(parents=True, exist_ok=True)
    package_file.write_text("\n".join(builder["owns"]) + "\n")
    return {
        "builder": name,
        "worktree": str(worktree),
        "branch": builder_branch,
        "started": _now(),
        "brief": brief(builder, worktree, branch),
    }


def _minutes_since(started: str | None) -> float | None:
    if not started:
        return None
    begun = time.mktime(time.strptime(started, "%Y-%m-%dT%H:%M:%SZ"))
    now = time.mktime(time.gmtime())
    return round((now - begun) / 60, 1)


def _quick_check() -> bool:
    if not Path("scripts/check.sh").exists():
        print("scripts/check.sh not found: quick check skipped")
        return True
    return subprocess.run(["scripts/check.sh", "--quick"]).returncode == 0


def log_run(row: dict) -> None:
    RUN_LOG.parent.mkdir(parents=True, exist_ok=True)
    with RUN_LOG.open("a") as f:
        f.write(json.dumps(row) + "\n")


def finish(name: str, started: str | None = None, extra: dict | None = None) -> int:
    """Commit a builder's work, refuse stray files, merge, clean up, check."""
    branch = change_branch()
    builder = find_builder(load_team(branch), name)
    worktree, builder_branch = _paths(branch, name)
    (worktree / PACKAGE_FILE).unlink(missing_ok=True)
    git("add", "-A", cwd=worktree)
    if git("status", "--porcelain", cwd=worktree):
        ids = ", ".join(builder["packages"])
        git("commit", "-m", f"Build: {name} ({ids})", cwd=worktree)
    changed = git("diff", "--name-only", f"{branch}...{builder_branch}").splitlines()
    stray = outside_package(changed, builder["owns"])
    if stray:
        print(f"Not merged: {name} changed files outside its package:", *stray)
        print(f"Its work is on branch {builder_branch}, worktree {worktree}.")
        return 1
    git("merge", "--no-ff", builder_branch, "-m", f"Build: merge {name}")
    git("worktree", "remove", str(worktree))
    git("branch", "-d", builder_branch)
    passed = _quick_check()
    row = {
        "time": _now(),
        "branch": branch,
        "builder": name,
        "packages": builder["packages"],
        "points": builder["points"],
        "success": True,
        "check_passed": passed,
        "minutes": _minutes_since(started),
        "runtime": "claude-code",
    }
    log_run({**row, **(extra or {})})
    return 0 if passed else 1


# --- The Agent SDK runner ---------------------------------------------------


def agent_instructions(name: str) -> str:
    """An agent file's body, without its frontmatter: one source for both runtimes."""
    text = Path(f".claude/agents/{name}.md").read_text()
    return re.sub(r"\A---\n.*?\n---\n", "", text, flags=re.S)


def _sdk():
    try:
        return importlib.import_module("claude_agent_sdk")
    except ImportError as error:
        raise RuntimeError("the SDK runner needs: uv add claude-agent-sdk") from error


async def _guard(input_data: dict, tool_use_id: str | None, context: object) -> dict:
    tool_input = input_data.get("tool_input", {})
    path = tool_input.get("file_path") or tool_input.get("notebook_path") or ""
    error = ownership_error(path, input_data.get("cwd")) if path else None
    if not error:
        return {}
    decision = {"permissionDecision": "deny", "permissionDecisionReason": error}
    return {"hookSpecificOutput": {"hookEventName": "PreToolUse", **decision}}


async def run_builder(info: dict, args: argparse.Namespace) -> dict:
    sdk = _sdk()
    options = sdk.ClaudeAgentOptions(
        cwd=info["worktree"],
        system_prompt={
            "type": "preset",
            "preset": "claude_code",
            "append": agent_instructions("builder"),
        },
        setting_sources=["project"],
        permission_mode="acceptEdits",
        allowed_tools=[
            "Read",
            "Edit",
            "Write",
            "Grep",
            "Glob",
            "Skill",
            "Bash(uv sync*)",
            "Bash(uv run *)",
            "Bash(bun install*)",
            "Bash(bun run *)",
            "Bash(scripts/check.sh*)",
            "Bash(git status*)",
            "Bash(git diff*)",
        ],
        disallowed_tools=["Agent"],
        max_budget_usd=args.budget,
        max_turns=args.max_turns,
        hooks={
            "PreToolUse": [
                sdk.HookMatcher(
                    matcher="Edit|Write|MultiEdit|NotebookEdit", hooks=[_guard]
                )
            ]
        },
    )
    result = None
    async for message in sdk.query(prompt=info["brief"], options=options):
        if isinstance(message, sdk.ResultMessage):
            result = message
    ok = result is not None and result.subtype == "success" and not result.is_error
    return {
        "info": info,
        "ok": ok,
        "report": getattr(result, "result", None) or "(no report)",
        "cost_usd": getattr(result, "total_cost_usd", None),
        "turns": getattr(result, "num_turns", None),
    }


def _confirm(question: str, assume_yes: bool) -> bool:
    if assume_yes:
        return True
    return input(f"{question} [y/N] ").strip().lower() in {"y", "yes"}


async def _run_wave_builders(infos: list[dict], args: argparse.Namespace) -> list:
    return await asyncio.gather(*(run_builder(info, args) for info in infos))


def run_wave(wave: dict, args: argparse.Namespace) -> int:
    # Worktrees are made one at a time: git doesn't like parallel ref updates.
    infos = [prepare(b["name"]) for b in wave["builders"]]
    outcomes = asyncio.run(_run_wave_builders(infos, args))
    for outcome in outcomes:
        print(f"\n=== {outcome['info']['builder']}\n{outcome['report']}")
    failed = [o["info"]["builder"] for o in outcomes if not o["ok"]]
    if failed:
        print(f"\nStopped: {', '.join(failed)} didn't finish. Worktrees kept.")
        return 1
    names = ", ".join(o["info"]["builder"] for o in outcomes)
    if not _confirm(f"Merge {names} into this branch?", args.yes):
        print("Not merged. Worktrees kept for you to inspect.")
        return 1
    for o in outcomes:
        extra = {"runtime": "sdk", "cost_usd": o["cost_usd"], "turns": o["turns"]}
        if finish(o["info"]["builder"], o["info"]["started"], extra):
            return 1
    return 0


def run_sdk(args: argparse.Namespace) -> int:
    team = load_team(change_branch())
    print(json.dumps(team, indent=2))
    if team["mode"] == "solo":
        print("Solo change: build it in one session (ai-native/playbook/04). Nothing to run.")
        return 0
    question = (
        f"Start up to {team['peak_builders']} builder(s) at a time, "
        f"capped at ${args.budget:.2f} each?"
    )
    if not _confirm(question, args.yes):
        return 1
    for wave in team["waves"]:
        if run_wave(wave, args):
            return 1
    print("All waves merged. Next: the verifier, then review and IMPROVE.md.")
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--plan-only", action="store_true", help="print the team plan")
    mode.add_argument("--prepare", metavar="BUILDER", help="make its worktree")
    mode.add_argument("--finish", metavar="BUILDER", help="check, merge, clean up")
    mode.add_argument("--hook-owned", action="store_true", help=argparse.SUPPRESS)
    parser.add_argument("--plan", type=Path, help="plan.md to read (--plan-only)")
    parser.add_argument("--started", help="time --prepare printed (for the log)")
    parser.add_argument("--budget", type=float, default=BUILDER_BUDGET_USD)
    parser.add_argument("--max-turns", type=int, default=BUILDER_MAX_TURNS)
    parser.add_argument("--yes", action="store_true", help="don't ask before steps")
    args = parser.parse_args(argv)
    try:
        if args.hook_owned:
            return hook_owned()
        if args.plan_only:
            branch = "" if args.plan else change_branch()
            print(json.dumps(load_team(branch, args.plan), indent=2))
            return 0
        if args.prepare:
            print(json.dumps(prepare(args.prepare), indent=2))
            return 0
        if args.finish:
            return finish(args.finish, args.started)
        return run_sdk(args)
    except (ValueError, RuntimeError, OSError) as error:
        print(f"orchestrate: {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
