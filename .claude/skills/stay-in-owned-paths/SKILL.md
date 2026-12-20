---
name: stay-in-owned-paths
description: "What a builder does when the work needs a change outside the files it owns: report it, never work around the hook. Use on every package, and whenever an edit is blocked."
---

# Stay in your owned paths

Your brief lists the files you own. The `owned-paths.sh` hook blocks edits to any
other file, and `orchestrate.py --finish` refuses to merge if any other file
changed, by any route, including Bash (`sed`, `cat >`, `mv`, `pip install`).

## When you need a change outside your files

1. **Don't make it,** and don't look for another route. No Bash writes, no
   copying the file under a new name, no monkeypatching it from your own file.
2. **Work around it inside your files only if the plan allows it** (for example,
   your own helper in a file you own). Otherwise stop that step.
3. **Report it** under _Needs from others_:
   `<path>: <the change, in one or two lines>; needed for <step>; blocks <test>`.
4. Finish everything else you can, and say which steps are blocked.

## Files you never edit, even if listed

`docs/spec.md`, `plan.md`, `docs/STATUS.md`, `STANDARDS.md`, `.env*`, `data/`.
Note what they should say under _Deviations_.

## Generated files

Lock files, caches and build output: `uv sync` may touch `uv.lock` in your
worktree. If it changes and you don't own it, say so under _Needs from others_
rather than leaving an unexplained diff.

## When a hook blocks you

Read its reason. It's telling you the file isn't yours. Report; don't retry.
