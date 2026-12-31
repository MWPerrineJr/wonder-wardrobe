# Plan: booth renters

Branch: `booth-renters` · From: intent.md (2026-12-31) and spec.md (`463865e`) · Approved by: Michael on 2026-12-31

## What people see

The Team tab, below the team:

```
Booth renters
People who rent a chair here and run their own shop in the app. Their clients and
money stay in their own account.

Jay's Chair              On your page                      [End link]
Nails by Kim             Not on your page: their shop is offline   [End link]
Invite                   Expires Jan 14        [Copy link] [Cancel]

[Invite a booth renter]

You rent at
The Cut                                                    [End link]
```

The invite page, `/booth-invite/<token>`:

```
The Cut invited you to be listed on their page
Your shop's name, photo and a link to your booking page will show there. The Cut
won't see your clients, appointments or money, and you won't see theirs.

Signed out:            [Create an account]  [Sign in]
Signed in, no shop:    [Set up your shop]        (comes back here afterwards)
Signed in, with shops: Which shop? (•) Jay's Chair      [Accept]
```

The barbershop's public page, below booking:

```
Independent professionals here
They run their own business. You book and pay them directly.

Jay's Chair     [Book with Jay's Chair]
```

## Choices to check

1. **A renter without a trial or paid plan can accept, but isn't listed yet.** After accepting, the
   page says so and offers "Choose a plan".
2. **Ending a link or cancelling an invite deletes it.** To link again, send a new invite.
3. **Whoever holds the link can accept it**, like any invite link. The owner sees who accepted on the
   Team tab and can end it. A shop can have 20 open invites at most.
4. **A cancelled link and a guessed one get the same message:** "This invite doesn't work. Ask the
   shop for a new one." A used or expired one says so.
5. **No change to the Terms or Privacy Policy.** The invite page says what will be shown before the
   renter accepts, and it's already public on their own page.

## How it's stored

One table, `booth_links`: an invite, and the link it becomes.

| Column           | What it holds                                           |
| ---------------- | ------------------------------------------------------- |
| `host_shop_id`   | the shop that invited; deleted with it                  |
| `renter_shop_id` | empty until accepted; the row is deleted with that shop |
| `token`          | random (`gen_random_uuid()`), unique                    |
| `expires_at`     | 14 days after it was made                               |
| `accepted_at`    | set together with `renter_shop_id`                      |

The database itself refuses a shop linked to itself, the same pair twice, and a row that is only half
accepted. Only the server can read or write the table, so a token never reaches anyone but the shop's
owner and whoever they send it to.

Accepting is one update that applies only while the invite is unused and not expired, so two people
tapping at once can't both get it.

## Files that change

- `drizzle/migrations/0029_booth_links.sql` (new) and `meta/_journal.json`
- `supabase/tests/99_booth_links.sql` (new)
- `src/integrations/supabase/types.ts`: the new table (Lovable regenerates it)
- `src/lib/booth-links.ts` (new): the 14 days, the limit, an invite's state and its messages, with a
  unit test
- `src/lib/booth-links.server.ts` (new): the renters to show on a shop's page
- `src/lib/booth-links.functions.ts` (new): list, invite, cancel or end, read an invite, accept
- `src/components/booth-renters-panel.tsx` (new), shown by `owner.tsx` in the Team tab
- `src/routes/booth-invite.$token.tsx` (new): kept out of the sitemap and search engines
- `src/routes/_authenticated/onboarding.owner.tsx`: returns to the invite when it came from one
- `src/lib/shops.functions.ts` and `src/routes/shop.$slug.tsx`: the list on the public page
- `e2e/full/booth-renters.spec.ts` (new)
- `docs/spec.md`: R36 (new), R2, R7, the file list and the tests

## Every place this touches shops (rule R2 in CLAUDE.md)

| Place                                                                             | What it needs                                                             |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `shops.functions.ts`, a shop's public page                                        | adds live renters of the same kind (test or real)                         |
| `shops.functions.ts`, the list of shops                                           | nothing: a renter is listed like any shop                                 |
| `owner.functions.ts`, creating a shop                                             | nothing: the invite is accepted afterwards, on its page                   |
| `shop-deletion.server.ts`, `account-deletion.server.ts`, the `shop-lifecycle` job | nothing: the database deletes the link with either shop; a test proves it |
| `slots`, `booking`, `walk-in`                                                     | nothing: a renter's times are in their own shop                           |
| `checkout`, `sales-records`, `clients`, analytics, billing                        | nothing: they work on one shop, and a link gives no access                |

## Order of work

### Phase 1: the table — built, in pull request #49

1. The database tests, seen to fail, then the migration.
2. Its own pull request, merged first. Lovable applies it, then a read-only query confirms the table,
   its rules and 0 rows.

### Phase 2: invite and accept — built locally, not committed

1. Unit tests, then `booth-links.ts`.
2. Server functions. Each checks the owner (`requireOwnedShop`) and the kind of shop
   (`requireShopKind`), and each check has a test that fails without it.
3. The Team tab, the invite page, and the return from onboarding.

### Phase 3: the public page — built locally, not committed

1. The list on the shop's page: live renters only, nothing shown when there are none.
2. The spec, and screenshots in light and dark, on a phone and a computer, for Michael.
3. `scripts/check.sh`, the reviews by Claude and Codex, then the second pull request.

Pay by phone starts after this, on its own branch.

## Work packages

Empty: a solo build.

| ID  | Owns (files) | Depends on | Size | Skill |
| --- | ------------ | ---------- | ---- | ----- |

## Risks

- **A link gives access it shouldn't.** No existing access rule changes; the browser test signs in as
  each owner and asks for the other's records.
- **The invite gets lost during sign-up**, when the email is confirmed or with Google sign-in. The
  first is tested in the browser; Google is checked by hand in the preview.
- **The shop's page gets slower.** It asks whether each renter is live, all at once, and only when the
  shop has renters.
- **Merging the code before the table exists** would break the preview: phase 1 goes first.

## Alternatives considered and rejected

- **Renters sign in inside the barbershop's account,** with their own payouts and totals: rejected by
  Michael. It splits every money record by person, and privacy would depend on every screen.
- **The owner types the renter's shop address and it shows at once:** rejected. A shop could list
  someone who never agreed.
- **The app emails the invite:** not needed. The owner already talks to the renter.
- New dependencies: none.

## Proof

| Success criterion                          | Proved by                                                      |
| ------------------------------------------ | -------------------------------------------------------------- |
| 1. All checks pass                         | `scripts/check.sh`                                             |
| 2. Invite, accept, shown, opens booking    | `booth-renters.spec.ts`                                        |
| 3. A new person signs up from the invite   | `booth-renters.spec.ts`; Google by hand                        |
| 4. Used, cancelled, expired, guessed       | unit tests of the messages; `booth-renters.spec.ts`            |
| 5. Only the shop's owner                   | `booth-renters.spec.ts`, calling the server functions directly |
| 6. Neither sees the other's records        | `99_booth_links.sql` and `booth-renters.spec.ts`               |
| 7. Offline disappears, live returns        | `booth-renters.spec.ts`, both ways                             |
| 8. Either side ends it, records stay       | `booth-renters.spec.ts`, once from each side                   |
| 9. Not itself, not twice, not test to real | `99_booth_links.sql`; `booth-renters.spec.ts` for test shops   |
| 10. Deleting either shop                   | `99_booth_links.sql`, once for each side                       |
| 11. By hand on a phone                     | Michael, in the preview                                        |

## Deviations

- An invite shows the days left ("expires in 14 days") instead of a date, so no time zone is involved.
- An expired invite stays on the Team tab until the owner removes it. It doesn't count towards the 20.
- `src/lib/booth-links.server.ts` is only needed for the public page, so it comes in phase 3.

- One "Add someone" choice on the Team tab, "Works for the shop" or "Rents a booth", replaces the separate
  invite button (Michael, 2026-12-31: owners should designate which someone is).
- Every plan can invite renters. A limit to Team and Enterprise was considered and dropped the same day: the
  renter already pays for their own plan. The price becomes $120 per barber, in its own change.

## Review decisions

- Phase 1, 2026-12-31: Claude and Codex reviewed the table and its test. Neither found anything to fix.
- Phase 2, 2026-12-31: Codex found that two invites made at the same moment could take a shop past 20 open
  invites. Claude disagrees that it needs fixing: the limit only keeps an owner's own list tidy, one
  extra invite harms nobody, and a database lock would be more code than the rule is worth.
- Phase 3 and the whole change, 2026-12-31: Codex said the "End link" box stays open after the link ends.
  Claude disagrees: `AlertDialogAction` closes its own box, which clears the chosen shop. The two "ends the
  link" tests prove it, because the shop's name, which is in the box's title, must be gone from the page.
