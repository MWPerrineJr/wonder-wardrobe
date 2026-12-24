# Plan: light and dark mode

Branch: `light-dark-mode` · From: intent.md (2026-12-24) · Approved by: Michael on 2026-12-24 (phase 1)

## Files that change

- `src/styles.css`: the light palette, colors for text over photos, frosted panels
- `src/lib/theme-contrast.test.ts` (new)
- `src/routes/shop.$slug.tsx`: the banner photo stays dark in both themes
- `src/lib/theme.ts` (new) + test: the rule, the page-head script, saving
- `src/hooks/use-saved-theme.ts` (new): follows the device and other tabs
- `src/components/theme-menu.tsx` (new), placed by `account-nav.tsx`, `legal-page.tsx` and the
  routes `index`, `auth`, `provider`, `shop.index`, `shop.$slug` and `account`
- `src/routes/__root.tsx`: the page-head script
- `e2e/theme.smoke.spec.ts` (new)
- `docs/spec.md` (R30, Testing)
- `docs/changes/light-dark-mode/theme-screenshots/`: JPEGs of five pages, side by side in `compare.html`

## Order of work

### Phase 1: the light palette — done, approved by Michael on 2026-12-24

1. Contrast test, then the palette.
2. Screenshots of five pages in both themes.

### Phase 2: the switch — done

1. The rule: a saved choice wins; no saved choice means dark; System follows the device.
2. A small script in the page head sets `data-theme` before the first paint.
3. The Light / Dark / System menu, for signed-in people and visitors.
4. A look at the other main pages in light mode, desktop and phone. Not looked at: the survey
   page, onboarding, support, admin sign-ups and Stripe's embedded payment form.

## Risks

- A page may still have a color made for dark only. Phase 2 step 4 looked at the main ones.
- Storage can be blocked in the browser; then the page stays dark and nothing breaks.

## Alternatives considered and rejected

- `next-themes`: a new dependency for one attribute and one saved value.
- Separate `dark:` classes on every element: hundreds of edits; swapping the named colors
  covers them all.

## Proof

| Success criterion | Proved by                              |
| ----------------- | -------------------------------------- |
| 1                 | `scripts/check.sh`                     |
| 2                 | `theme-contrast.test.ts`               |
| 3, 4, 5           | `theme.test.ts`; `theme.smoke.spec.ts` |
| 6                 | screenshots, shown on 2026-12-24       |

## Review decisions

- **Codex: hide the shop page's theme menu on phones.** No change needed. The menu sits inside
  the page's top bar, which is already hidden on phones (`hidden md:flex`), and the phone
  screenshot shows no menu.

## Deviations log

| Date | What changed from the plan | Why |
| ---- | -------------------------- | --- |
