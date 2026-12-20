#!/usr/bin/env bash
# Stop hook: runs `scripts/check.sh --quick` when the agent finishes a turn. On a
# failure it blocks the stop once and sends the failures back to fix. If the agent
# is already continuing because of this hook (stop_hook_active), it lets it stop,
# so it can't loop forever.
LINES_PER_FAILURE=40

input=$(cat)
active=$(printf '%s' "$input" | python3 -c 'import json,sys; print(str(json.load(sys.stdin).get("stop_hook_active", False)).lower())' 2>/dev/null)
[ "$active" = "true" ] && exit 0

cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0
[ -x scripts/check.sh ] || exit 0

log=$(mktemp "${TMPDIR:-/tmp}/check-quick.XXXXXX")
if scripts/check.sh --quick >"$log" 2>&1; then
  rm -f "$log"
  exit 0
fi

# check.sh heads each check with "=== <name>: <command>" and ends with a summary.
{
  echo "scripts/check.sh --quick failed. Fix these before you stop, without weakening any rule:"
  echo
  sed -n '/^=== Summary/,$p' "$log"
  sed -n 's/^FAIL  //p' "$log" | sed 's/ (.*//' | while IFS= read -r name; do
    printf '\n--- %s (last %s lines)\n' "$name" "$LINES_PER_FAILURE"
    awk -v head="=== $name:" 'index($0, head) == 1 { on = 1; next } /^=== / { on = 0 } on' "$log" |
      tail -n "$LINES_PER_FAILURE"
  done
} >&2
rm -f "$log"
exit 2
