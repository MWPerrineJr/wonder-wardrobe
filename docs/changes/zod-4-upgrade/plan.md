# Plan: zod 4 upgrade

Branch: `zod-4-upgrade` · From: intent.md (22f15dc) and spec.md (4eccbf4) · Approved by: Michael Perrine on 2026-12-20

C2 data check, done before the plan (2026-12-20): a read-only query in
Lovable's chat counted the stored values in every `uuid` column of the
`public` schema that `uuid()` in zod 4 would refuse. All 61 columns returned 0.
Keeping `uuid()` is safe.

## Files that change

New plain modules. Schemas move into them unchanged, so unit tests can load
them (spec C6). Each imports only `zod` and other plain modules, by relative
path with `.ts`:

- `src/lib/booking.schemas.ts` (new): `CreateBookingInput`, from
  `booking.functions.ts`.
- `src/lib/walk-in.schemas.ts` (new): `WalkInInput`, from `walk-in.functions.ts`.
- `src/lib/account.schemas.ts` (new): `UpdateProfileInput` and the
  delete-confirmation schema, from `account.functions.ts`.
- `src/lib/survey.schemas.ts` (new): the `submitSurveyFeedback` input, from
  `survey.functions.ts`.
- `src/lib/owner.schemas.ts` (new): `providerNameSchema`, `timeZoneSchema`,
  `CreateShopInput`, `UpdateShopInput`, `ShopLinksInput`, `ServiceFields` and
  `HourRow`, from `owner.functions.ts`. This is also where the R19 fix goes
  (phase 2).
- `src/lib/shop-search.ts` (new): the `/shop` search schema, from
  `src/routes/shop.index.tsx`.
- `src/lib/mcp-tool-schemas.ts` (new): the `inputSchema` shapes of the four
  MCP tools that take arguments.
- `src/lib/ai-output-schemas.ts` (new): `briefingSchema`, `reviewSchema` and
  `reportSchema` (with `themeSchema`, `suggestionSchema`, `SENTIMENTS` and
  `URGENCIES`).

Edited to import the moved schemas. Nothing else in these files changes:

- `src/lib/booking.functions.ts`, `walk-in.functions.ts`,
  `account.functions.ts`, `survey.functions.ts`, `owner.functions.ts`.
- `src/lib/analytics-insights.server.ts`, `src/lib/feedback-analysis.server.ts`.
- `src/lib/mcp/tools/list-shop-services.ts`, `list-shop-bookings.ts`,
  `list-shop-feedback.ts`, `update-feedback-status.ts`.

Edited for zod 4:

- `package.json`, `bun.lock`: `zod ^4.6.6`; `@tanstack/zod-adapter` removed.
- `src/routes/shop.index.tsx`: `validateSearch` takes the schema directly
  (zod 4 implements Standard Schema), without `zodValidator` or `fallback`.
- `src/routes/api/public/emails/survey-invite.ts`,
  `src/routes/lovable/email/transactional/send.ts`: `z.record(z.unknown())`
  becomes `z.record(z.string(), z.unknown())`, which has the same meaning. The
  one-argument form is a type error in zod 4.
- Any other file only if `bun run typecheck` or `bun run lint` fails on it after
  the upgrade. Each one is recorded in the deviations log.

Tests (new):

- `src/lib/validation-messages.test.ts`: the R20 messages, the R19 partial
  update, and the onboarding category default.
- `src/lib/shop-search.test.ts`: the `/shop` search schema (R23).
- `src/lib/mcp-tool-schemas.test.ts`: the MCP tool arguments (R24).
- `src/lib/ai-output-schemas.test.ts`: the AI output schemas, with fixtures
  (R25).
- `src/lib/dependencies.test.ts`: `package.json` and `bun.lock` (R16).
- `e2e/full/customer.spec.ts` (edited): `/shop?slug=` redirects, and a
  non-string slug shows the shop list.

Docs:

- `docs/spec.md`: Architecture names the new plain modules; Testing names the
  new test files.
- `sessions.md`: status when the build finishes.
- This plan: phase status and deviations log.

## Order of work

Each phase ends with a commit that builds and works, because commits reach the
Lovable editor once merged (intent, Lovable sync).

### Phase 1: pin today's behaviour on zod 3 — done

The schemas move first, and the tests run against zod 3 first. That way they
record what's accepted today, not what zod 4 does.

1. Create the eight plain modules. Copy each schema character for character,
   then import it in the file it came from and delete the original there.
   `owner.schemas.ts` imports `isTimeZone` from `./booking-time.ts`,
   `HEARD_ABOUT_VALUES` from `./attribution.ts` and `categorySchema` from
   `./categories.ts`. `account.schemas.ts` imports `DELETE_CONFIRMATION_WORD`
   and `isDeletionConfirmed` from `./account-deletion.ts`. All of them load
   under the plain test runner (checked 2026-12-20).
2. Write `validation-messages.test.ts`:
   - One test per message in each row of the R20 table. Each one parses an input that
     breaks exactly that rule, then asserts that an issue at the expected
     `path` has that exact `message`.
   - "Labels can be 30 characters max" and "You can add up to 5 custom links":
     assert that `ShopLinksInput` refuses first with a different message, and
     that `normalizeCustomLinks` in `social-links.ts` gives the R20 text (R20,
     last paragraph).
   - R19: `ServiceFields.partial().parse({ is_active: false })` has no
     `category` key.
   - Fallback: an onboarding service without a category gets `hair_barber`.
3. Write `shop-search.test.ts`:
   - `{ slug: "a-shop" }` gives `"a-shop"`;
   - `{}`, `{ slug: 123 }` and `{ slug: ["a"] }` give `slug: undefined`;
   - parsing never throws.
4. Write `mcp-tool-schemas.test.ts`: for each of the four shapes,
   `z.object(shape)` accepts a valid argument set and refuses an invalid one,
   for example a non-uuid `shop_id` or `limit: 201`.
5. Write `ai-output-schemas.test.ts`: each schema parses a known-good fixture
   and refuses a malformed one (a missing field, or a value outside an enum).
   The fixtures are inline objects; no model is called.
6. Add to `e2e/full/customer.spec.ts`:
   - `/shop?slug=<seeded slug>` ends at `/shop/<slug>`;
   - `/shop?slug=123` shows the shop list, with no error page.
7. Break-it check, so the tests are known to be able to fail. Change one R20
   message, one MCP limit and the search `catch` in turn, see the matching test
   fail, then restore each one.
8. Run `scripts/check.sh`. Every step passes except Audit, which fails on
   GHSA-mrhx-c7xc-m3w5 as it does on `main`. Commit: `Build: phase 1`.

### Phase 2: upgrade zod — done

This is the riskiest step. It comes right after the safety net, so every
change in behaviour shows up as a failing test.

1. Write `dependencies.test.ts`. It reads `package.json` and `bun.lock`, and
   asserts three things:
   - `zod` is asked for at `^4.6.6` or above;
   - every `zod@` version in the lockfile is 4.6.6 or later;
   - `@tanstack/zod-adapter` appears in neither file.

   Run it: it fails on zod 3.25.76, which is the right reason.

2. Run `bun remove @tanstack/zod-adapter`, then `bun add zod@^4.6.6`.
   `dependencies.test.ts` now passes.
3. Run `bun run test`. Expected: the R19 test fails, because zod 4 fills in
   `category: "hair_barber"`. That's the failure C1 predicted. Any other failing
   test is a change in behaviour: stop and record it before fixing anything.
4. R19 fix in `owner.schemas.ts`:
   - `ServiceFields` keeps its fields, with `category` as the enum without a
     default;
   - `CreateServiceFields = ServiceFields.extend({ category: <enum>.default("hair_barber") })`
     is used by `createService`;
   - `updateService` uses `ServiceFields.partial()`.

   The R19 test passes, and new services still get `hair_barber`.

5. `shop-search.ts`: `z.object({ slug: z.string().optional().catch(undefined) })`.
   `shop.index.tsx` uses `validateSearch: shopSearchSchema`.
6. The two HTTP routes: `z.record(z.string(), z.unknown())`.
7. Run `bun run typecheck` and `bun run lint`. Fix only what they report, and
   log each extra file in the deviations log.
8. Run `bun why zod`: it lists only 4.6.6 or later. Paste the output into the
   PR.
9. Run `scripts/check.sh`. It ends with `All checks passed.` Commit:
   `Build: zod 4`.

### Phase 3: docs and release check — steps 1 and 3 done, step 2 done locally, 4 to do

1. `docs/spec.md`: Architecture lists the new plain modules; Testing names
   the new test files. R16 to R26 already describe the result.
2. `sessions.md`: record the upgrade as done. Done locally; `sessions.md` is
   kept out of git by `.git/info/exclude`, so the branch doesn't show it.
3. Push. CI on PR #6 goes green, the audit step included. Done: all 7
   checks pass on `c67da75`.
4. After the merge and publish, the person does the C8 check on the Lovable
   preview: refresh one AI briefing and one shop report. Both come back
   without "unusable" messages.

## Work packages

Solo build. The phases depend on each other in order, and most files are
touched in both phase 1 and phase 2.

| ID  | Owns (files) | Depends on | Size | Skill |
| --- | ------------ | ---------- | ---- | ----- |

## Risks

- **Moving schemas changes behaviour by accident.** Checked by copying them
  verbatim, and by phase 1 ending green on zod 3 before any version changes.
- **Zod 4 accepts or refuses different input in places we didn't predict.**
  Checked by the phase 1 tests running unchanged against zod 4 (phase 2, step
  3). For schemas that didn't move, the full Playwright journeys (booking,
  walk-in, owner, analytics, team, opening hours) still have to pass in
  `scripts/check.sh`.
- **Category reset (C1).** Checked by the R19 test, which must fail before the
  fix and pass after it.
- **Defaults outside the moved schemas** (`environment` `live`, `days` 30,
  inbox filter `all`) are top-level defaults, which zod 4 handles as zod 3
  did. Checked by the analytics and support journeys in the full Playwright
  run. They have no new unit test (see Alternatives).
- **Type errors in unexpected places.** Zod 4 changes inferred types
  (`.default`, `.catch`, input vs output). Checked by `bun run typecheck`,
  which is a named step (phase 2, step 7). Fixes are limited to what it reports.
- **`/shop` search types.** Standard Schema infers the route's search input
  from the schema. The `<Link to="/shop">` calls without `search` in
  `index.tsx`, `demo-tour.tsx` and `shop.$slug.tsx` must still typecheck.
  Checked by typecheck and the new Playwright test.
- **MCP argument checks and their JSON Schema.** `@lovable.dev/mcp-js` 0.23.0
  is built against zod `^4.1.13` (its dev dependency), and the MCP SDK accepts
  zod 3 or 4. Checked by `mcp-tool-schemas.test.ts` for acceptance and
  refusal. The JSON Schema MCP clients see can't be tested here (spec: "/mcp
  with a real signed-in user" is not in the project yet). Accepted in C8.
- **AI structured output.** `ai` 7.0.88 accepts zod `^4.1.8`. Checked by
  `ai-output-schemas.test.ts` with fixtures, and by the C8 preview check after
  publishing.
- **A second zod copy remains.** `@tanstack/router-generator` already uses its
  own zod 4.6.6. Checked by `dependencies.test.ts` and `bun why zod`.
- **Lockfile drift breaks CI or Lovable.** CI runs
  `bun install --frozen-lockfile` and `git diff --exit-code bun.lock`. Checked
  by committing `bun.lock` with `package.json`, and by CI on the PR.
- **Leakage:** none applies. This change has no data split, model or features.

## Alternatives considered and rejected

- `z.guid()` in place of `uuid()`: rejected in C2, and the data check found no
  ids it would save.
- Proving the messages through Playwright only: rejected in C6, because it's
  slower and misses most messages.
- Importing `zod/v3` from the zod 4 package: rejected. R16 says to import from
  `"zod"`, and that path is the zod 3 code, so it's unclear it carries the fix.
- Keeping `@tanstack/zod-adapter` with an override or an audit exception:
  rejected by the intent's constraints.
- Moving every schema, including the default-only ones in
  `analytics.functions.ts`, `feedback.functions.ts` and
  `support-inbox.functions.ts`: rejected under "minimal port". Their defaults
  behave the same in zod 4, and the Playwright journeys cover them.
- Merging the three phone rules into one shared schema: rejected under
  "minimal port". They stay as three verbatim copies.
- New dependencies, and the case for each: none. `zod` goes from 3.25.76 to
  4.6.6 (the point of the change), and `@tanstack/zod-adapter` is removed.

## Proof

| Success criterion                                                                | Proved by                                                                                                                                          |
| -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. `scripts/check.sh` passes and ends with `All checks passed.`                  | `scripts/check.sh` (phase 2, step 9)                                                                                                               |
| 2. `bun run audit` exits 0, without GHSA-mrhx-c7xc-m3w5                          | The Audit step in `scripts/check.sh`, and in CI                                                                                                    |
| 3. `package.json` asks for `zod ^4.6.6`; `bun why zod` lists nothing below 4.6.6 | `src/lib/dependencies.test.ts` ("asks for zod 4.6.6 or later", "lockfile has no zod below 4.6.6"), plus the `bun why zod` output in the PR         |
| 4. `@tanstack/zod-adapter` in neither `package.json` nor `bun.lock`              | `src/lib/dependencies.test.ts` ("zod-adapter is gone")                                                                                             |
| 5. `/shop?slug=` redirects; a missing or non-string slug shows the list          | `src/lib/shop-search.test.ts`, and `e2e/full/customer.spec.ts` ("/shop?slug redirects to the shop", "/shop with a non-string slug shows the list") |
| 6. Each custom message in the 6 files, word for word                             | `src/lib/validation-messages.test.ts`, one test per R20 message                                                                                    |
| 7. MCP tools accept and refuse; AI output schemas parse and reject               | `src/lib/mcp-tool-schemas.test.ts`, `src/lib/ai-output-schemas.test.ts`                                                                            |
| 8. CI on the pull request is green, audit included                               | The CI run on PR #6 after phase 3, step 3                                                                                                          |
| Spec R19 (C1): a partial update keeps the stored category                        | `src/lib/validation-messages.test.ts` ("partial service update has no category")                                                                   |
| Spec fallback: an onboarding service with no category gets `hair_barber`         | `src/lib/validation-messages.test.ts` ("onboarding category defaults to hair_barber")                                                              |
| Spec fallback: `/shop` with a bad slug shows the list                            | As criterion 5                                                                                                                                     |
| C8: AI briefing and shop report still work                                       | Manual check on the Lovable preview after publishing (phase 3, step 4)                                                                             |

## Deviations log

| Date       | What changed from the plan                                                                                                                                                                                                           | Why                                                                                                                                                             |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-21 | `walk-in.schemas.ts` also exports `dateSchema`, which `getWalkInSlots` imports back.                                                                                                                                                 | `WalkInInput` and `getWalkInSlots` share it; one copy keeps them the same.                                                                                      |
| 2026-12-21 | `owner.schemas.ts` also imports `DEFAULT_TIME_ZONE` from `./booking-time.ts`.                                                                                                                                                        | `CreateShopInput` falls back to it (`timeZoneSchema.catch(DEFAULT_TIME_ZONE)`); the plan listed only `isTimeZone`.                                              |
| 2026-12-21 | `shop-search.ts` imports `fallback` from `@tanstack/zod-adapter` in phase 1, and `shop.index.tsx` keeps `zodValidator` until phase 2.                                                                                                | The schema moves verbatim first, so the phase 1 tests record today's behaviour. Phase 2 step 5 removes both.                                                    |
| 2026-12-21 | The new schema names are `DeleteAccountInput` (account), `SubmitSurveyFeedbackInput` (survey), `shopSearchSchema`, and `listShopServicesInput`, `listShopBookingsInput`, `listShopFeedbackInput`, `updateFeedbackStatusInput` (MCP). | Those schemas were inline and had no name. The plan didn't name them.                                                                                           |
| 2026-12-21 | `validation-messages.test.ts` has two tests the Proof table doesn't list: "a new service without a category gets hair_barber" and "an unknown time zone when creating a shop is saved as America/Chicago".                           | Spec Fallbacks: "Each needs a test". The first also guards the R19 fix in phase 2 step 4 ("new services still get `hair_barber`").                              |
| 2026-12-21 | Phase 2: "a new service without a category gets hair_barber" now parses with `CreateServiceFields` instead of `ServiceFields`. Approved by Michael Perrine on 2026-12-21.                                                            | Step 4 moves the default onto `CreateServiceFields`, which `createService` uses. The test still checks the same behaviour, now against that schema.             |
| 2026-12-21 | `ai-output-schemas.ts` also exports `SENTIMENTS` and `URGENCIES`; `owner.schemas.ts` also exports `providerNameSchema` and `timeZoneSchema`.                                                                                         | `owner.functions.ts` imports `providerNameSchema` back for its provider-name functions. Nothing imports the other three; on `main` they were private constants. |
| 2026-12-21 | After review: `owner.schemas.ts` exports `UpdateServiceFields = ServiceFields.partial()`, and `updateService` and the R19 test both use it (step 4 said `updateService` uses `ServiceFields.partial()` inline).                      | The test now checks the schema `updateService` really uses. A copy in the test would still pass if `updateService` changed to a schema with defaults.           |
