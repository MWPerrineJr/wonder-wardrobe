#!/usr/bin/env bash
# One command for every check (TypeScript + Bun stack). Runs them all, even
# after one fails, prints a summary and exits non-zero if any failed. Each check
# runs only if package.json has that script, so it fits any Bun project.
#
#   scripts/check.sh           every check, then the database and browser tests
#   scripts/check.sh --quick   format, lint, types, unit tests, migrations, secrets
#                              (history + uncommitted changes)
#
# Needs: bun, node, gitleaks. Full mode also needs the project's local test stack
# (for example `bun run e2e:stack`, which needs Docker and the Supabase CLI).
set -uo pipefail

cd "$(dirname "$0")/.." || exit 1

QUICK=0
[ "${1:-}" = "--quick" ] && QUICK=1

results=()
failed=0

run() {
  # run <name> <command...>
  local name="$1"; shift
  echo "=== $name: $*"
  if "$@"; then
    results+=("PASS  $name")
  else
    results+=("FAIL  $name")
    failed=1
  fi
  echo
}

skip() {
  echo "=== $1: skipped ($2)"
  echo
  results+=("SKIP  $1 ($2)")
}

has_script() {
  node -e 'const s=require("./package.json").scripts||{}; process.exit(s[process.argv[1]]?0:1)' "$1" 2>/dev/null
}

script() {
  # script <check name> <package.json script>
  if has_script "$2"; then run "$1" bun run "$2"; else skip "$1" "no $2 script"; fi
}

if [ ! -d node_modules ]; then
  echo "=== Setup: node_modules missing, running bun install --frozen-lockfile"
  bun install --frozen-lockfile || { echo "bun install failed"; exit 1; }
  echo
fi

script "Formatting" format:check
script "Lint" lint
script "Types" typecheck
script "Unit tests" test
script "Migrations" migrations:check

if ! command -v gitleaks >/dev/null 2>&1; then
  echo "=== Secrets: gitleaks is not installed (brew install gitleaks)"
  results+=("FAIL  Secrets (gitleaks not installed)"); failed=1; echo
else
  if git rev-parse --git-dir >/dev/null 2>&1; then
    run "Secrets (history)" gitleaks git --log-opts="--all" --no-banner --redact
  else
    skip "Secrets (history)" "not a git repo"
  fi
  # Only what isn't committed yet: the history scan covers every commit, and
  # scanning the disk would read node_modules and build output.
  run "Secrets (uncommitted)" gitleaks git --pre-commit --no-banner --redact
fi

if [ "$QUICK" -eq 0 ]; then
  script "Audit" audit
  if has_script "e2e:stack"; then
    run "Test stack (start)" bun run e2e:stack
    script "Database tests" test:db
    script "Browser tests (full)" test:e2e:full
    has_script "e2e:stack:stop" && bun run e2e:stack:stop >/dev/null 2>&1
  else
    script "Database tests" test:db
  fi
  script "Browser tests (smoke)" test:e2e
fi

echo "=== Summary"
printf '%s\n' "${results[@]}"
if [ "$failed" -ne 0 ]; then
  echo "FAILED: fix the checks above without weakening any rule."
  exit 1
fi
echo "All checks passed."
