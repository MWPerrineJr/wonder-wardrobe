#!/usr/bin/env bash
# PreToolUse hook for builder subagents (.claude/agents/builder.md): a builder may
# edit only the files its work package owns, listed in .claude/PACKAGE at the
# root of its worktree. Edits outside any worktree are blocked too.
# scripts/orchestrate.py --finish re-checks the whole diff before any merge, so a
# write that slips past this hook (through Bash) still can't land.
# Exit 2 blocks the edit and sends the reason back to the builder.
exec python3 "${CLAUDE_PROJECT_DIR:-.}/scripts/orchestrate.py" --hook-owned
