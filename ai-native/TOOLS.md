# Tools: install, configure, verify (TypeScript + Bun stack)

## 1. Once per machine

| Tool                  | What it's for                                               | Install (Mac)                                               | Check                  |
| --------------------- | ----------------------------------------------------------- | ----------------------------------------------------------- | ---------------------- |
| Bun                   | Installs packages, runs the project's scripts               | `curl -fsSL https://bun.sh/install \| bash`                 | `bun --version`        |
| Node 22+              | Runs tests and scripts (`node --test`, `.mjs`)              | `brew install node@22`                                      | `node --version`       |
| gitleaks              | Finds secrets in files and git history                      | `brew install gitleaks`                                     | `gitleaks version`     |
| pre-commit            | Runs Prettier, ESLint and gitleaks on every commit          | `brew install pre-commit` (or `uv tool install pre-commit`) | `pre-commit --version` |
| gh (GitHub CLI)       | Opens and merges pull requests                              | `brew install gh`, then `gh auth login`                     | `gh auth status`       |
| uv                    | Runs the template's two Python scripts (orchestrate, retro) | `curl -LsSf https://astral.sh/uv/install.sh \| sh`          | `uv --version`         |
| Docker + Supabase CLI | The local test stack for database and full browser tests    | Docker Desktop; `brew install supabase/tap/supabase`        | `supabase --version`   |

Hooks also need `python3` on the PATH (macOS has it).

## 2. Once per project

```bash
bun install
bunx playwright install chromium   # browser tests
pre-commit install                 # should print: pre-commit installed at .git/hooks/pre-commit
chmod +x scripts/check.sh .claude/hooks/*.sh
```

## 3. Verify it works

```bash
scripts/check.sh --quick           # should end: All checks passed.
scripts/check.sh                   # also starts the local stack: database and browser tests
```

`check.sh` runs each check only if `package.json` has the script for it
(`format:check`, `lint`, `typecheck`, `test`, `migrations:check`, `audit`,
`e2e:stack`, `test:db`, `test:e2e:full`, `test:e2e`). A missing script shows as
SKIP in the summary, not FAIL.

## 4. When something trips

| Symptom                     | Fix                                                                                                                                                                               |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `gitleaks is not installed` | `brew install gitleaks`                                                                                                                                                           |
| A Secrets check fails       | Don't silence it. See which file and commit it names; rotate the key at the provider if it's real, then add a reviewed allow rule to `.gitleaks.toml` only for a known-safe value |
| Test stack won't start      | Docker running? `supabase --version` matches the version pinned in CI?                                                                                                            |
| Formatting fails            | `bun run format`, then re-run                                                                                                                                                     |

## 5. CI

The project's own CI workflow stays as it is. The template adds
`.github/workflows/secrets.yml`, a gitleaks scan on every push and pull request.
