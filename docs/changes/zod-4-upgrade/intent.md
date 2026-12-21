# Intent: zod 4 upgrade

Branch: `zod-4-upgrade` · Author: Michael Perrine (owner) · Date: 2026-12-20 · Status: draft
Source: `bun run audit` failure, advisory GHSA-mrhx-c7xc-m3w5 (high)

## Problem

`bun run audit` fails with one high-severity advisory: zod before 4.6.6 "can
exhaust memory while validating oversized constrained collections"
(GHSA-mrhx-c7xc-m3w5). We depend on zod 3.25.76. The fix is only in zod 4.6.6;
no zod 3 patch exists.

Who feels it:

- **Anyone shipping a change.** The audit is a step in `scripts/check.sh` and
  in CI. Since 2026-12-20, CI on `main` is red, and the audit is the only step
  that fails (run 50690035805). No branch can show a green build until it's
  fixed.
- **Shop owners and their customers.** The server validates untrusted input
  with zod, including the public endpoints under `src/routes/api/public/`.
  According to the advisory, one oversized request could use up the server's
  memory while it is being validated and take pages and bookings offline.

## Proposed outcome

The audit passes, CI on the change goes green, and only zod 4.6.6 or later is
installed. For shop owners and customers nothing changes: every form, booking
flow, search link, AI report and MCP tool accepts and refuses the same input as
today, and shows the same messages we wrote ourselves.

## Current baseline

- `package.json` asks for `zod ^3.25.76`, and 29 source files import it.
- Seven packages take zod as a peer: `ai`, `@ai-sdk/gateway`,
  `@ai-sdk/openai-compatible`, `@ai-sdk/provider-utils`, `@hookform/resolvers`,
  `@lovable.dev/mcp-js` and `@tanstack/zod-adapter`. All of them accept zod 4
  except `@tanstack/zod-adapter`, whose latest release (1.167.0) requires
  `zod ^3.23.8`.
- A copy of zod 4.6.6 is already installed for `@tanstack/router-generator` and
  `@modelcontextprotocol/sdk`.
- About 65 lines use APIs that zod 4 changed or deprecated (`.errors`,
  `.merge()`, `.passthrough()`, `z.string().email()`, custom-message options).

## Affected users, data and systems

- `package.json`, `bun.lock`.
- The 29 files that import zod: server functions in `src/lib/*.functions.ts`,
  `*.server.ts`, `src/lib/mcp/tools/*`, and the routes under `src/routes/`.
- The search params on `/shop` (`src/routes/shop.index.tsx`), the only user of
  `@tanstack/zod-adapter`.
- The AI structured outputs in `analytics-insights.server.ts` and
  `feedback-analysis.server.ts`, which pass zod schemas to `Output.object`.
- The five MCP tools, whose `inputSchema` is built from zod.
- The custom validation messages in the 6 files that define them:
  `walk-in`, `booking`, `account`, `survey`, `owner` and `social-links`.
- CI (`.github/workflows/ci.yml`, the audit step).

## Constraints

- **Minimal port.** Change only what zod 4 breaks, or what fails lint or
  typecheck. Deprecated forms that still work, such as `z.string().email()`,
  stay as they are. One exception, agreed in Design (spec C6): the schemas
  the tests cover move into plain modules so unit tests can load them.
- **Our own messages stay word for word.** Every validation message we wrote
  must read exactly as it does today. Where we never set a message, zod 4's
  default wording is acceptable.
- **No change in what is accepted.** Each schema accepts and refuses the same
  input as before.
- **Remove `@tanstack/zod-adapter`.** Agreed in the interview: pass the zod 4
  schema to `validateSearch` directly. No new dependencies.
- **Other dependencies keep their current versions.** A bump is allowed only
  if the plan shows zod 4 needs it.
- **No audit exceptions.** Don't ignore the advisory, lower `--audit-level` or
  pin zod with an override.
- **Lovable sync.** Commits on this branch reach the Lovable editor, so every
  commit must leave the app building and working. Don't rewrite history.
- **Validation stays on the server**, in the same places it is now.
- **Don't loosen tests.** Never skip, delete or weaken one (CLAUDE.md).

## Not in this change

- Moving deprecated forms to zod 4 style (`z.email()`, `.extend()` instead of
  `.merge()`, and so on). That belongs in a later idea in `roadmap.md`.
- Writing our own wording where we rely on zod's default messages today.
- Upgrading `ai`, the TanStack packages, `@hookform/resolvers` or other
  dependencies beyond what zod 4 needs.
- Tightening or relaxing any schema, or adding validation to endpoints that
  have none.
- Changing the audit step, its level or the CI workflow.

## Success criteria

1. `scripts/check.sh` passes and ends with `All checks passed.`
2. `bun run audit` exits 0 and no longer reports GHSA-mrhx-c7xc-m3w5.
3. `package.json` asks for `zod ^4.6.6` or later, and `bun why zod` lists no
   version below 4.6.6.
4. `@tanstack/zod-adapter` appears in neither `package.json` nor `bun.lock`.
5. A test proves that `/shop?slug=<slug>` still redirects to `/shop/<slug>`,
   and that `/shop` with no slug, or with a slug that isn't a string, shows the
   shop list instead of an error.
6. Unit tests prove that each custom validation message in the 6 files above
   is returned word for word for an input that breaks its rule.
7. Tests using the project's fakes prove two things. Each of the five MCP
   tools accepts a valid input and refuses an invalid one. Each AI output
   schema (`briefingSchema`, `reviewSchema`, `reportSchema`) parses a
   known-good fake model response and rejects a malformed one.
8. CI on the pull request is green, the audit step included.

## Open questions

- None. All three were answered in the interview (2026-12-20): remove the
  adapter, keep our own messages word for word but accept zod's new defaults,
  and do a minimal port.

## Decisions

<!-- Filled in when nobody could answer a question in time (for example a cloud
agent): the choice made, and why. -->
