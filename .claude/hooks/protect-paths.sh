#!/usr/bin/env bash
# PreToolUse guardrail (TypeScript + Bun stack): block edits to protected paths.
#   - .env*                    secrets never get written by the agent (.env.example is fine)
#   - supabase/migrations/**   applied history; new migrations go elsewhere
#   - drizzle/migrations/*.sql a migration already in git is applied; add a new one instead
#   - tests                    only while .claude/LOCK_TESTS exists (fix the code, not the test)
# Exit 2 blocks the action and sends the message on stderr back to Claude.
set -euo pipefail

input=$(cat)
path=$(printf '%s' "$input" | python3 -c 'import json,sys; t=json.load(sys.stdin).get("tool_input",{}); print(t.get("file_path") or t.get("notebook_path") or "")')
[ -z "$path" ] && exit 0

root="${CLAUDE_PROJECT_DIR:-$(pwd)}"
rel="${path#"$root"/}"

case "$rel" in
  .env.example) ;;
  .env|.env.*)
    echo "Blocked: .env files hold secrets and are edited by hand only. Update .env.example instead." >&2
    exit 2 ;;
  supabase/migrations/*)
    echo "Blocked: supabase/migrations/ is applied history. Add a new migration where the project keeps them (see AGENTS.md / CLAUDE.md)." >&2
    exit 2 ;;
  drizzle/migrations/*.sql)
    if git -C "$root" ls-files --error-unmatch "$rel" >/dev/null 2>&1; then
      echo "Blocked: $rel is already committed, so it may be applied. Write a new migration instead of editing it." >&2
      exit 2
    fi ;;
esac

if [ -f "$root/.claude/LOCK_TESTS" ]; then
  case "$rel" in
    e2e/*|tests/*|supabase/tests/*|*.test.ts|*.test.tsx|*.spec.ts|*.spec.tsx)
      echo "Blocked: tests are locked for this fix (.claude/LOCK_TESTS exists). Make the failing test pass by changing the code. Ask the user to remove the lock if the test itself is wrong." >&2
      exit 2 ;;
  esac
fi
exit 0
