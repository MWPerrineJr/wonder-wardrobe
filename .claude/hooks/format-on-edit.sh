#!/usr/bin/env bash
# PostToolUse: format the file Claude just edited so style drift never builds up.
# Uses the project's own Prettier and ESLint from node_modules. Never blocks.
input=$(cat)
path=$(printf '%s' "$input" | python3 -c 'import json,sys; print(json.load(sys.stdin).get("tool_input",{}).get("file_path",""))' 2>/dev/null)
[ -z "$path" ] || [ ! -f "$path" ] && exit 0

root="${CLAUDE_PROJECT_DIR:-.}"
bin="$root/node_modules/.bin"

case "$path" in
  *.ts|*.tsx|*.js|*.jsx|*.mjs|*.cjs)
    [ -x "$bin/eslint" ] && "$bin/eslint" --fix "$path" >/dev/null 2>&1
    [ -x "$bin/prettier" ] && "$bin/prettier" --write --log-level silent "$path" >/dev/null 2>&1 ;;
  *.json|*.css|*.md|*.yaml|*.yml|*.html)
    [ -x "$bin/prettier" ] && "$bin/prettier" --write --log-level silent --ignore-unknown "$path" >/dev/null 2>&1 ;;
esac
exit 0
