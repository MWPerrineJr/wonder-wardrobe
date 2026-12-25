# Plan: lighter rust text in dark, and light by default

Branch: `dark-link-color`, on top of `light-mode-pages` (PR #23) · Asked for by Michael on 2026-12-24

## What changes

1. **Rust text in the dark theme** is `#c88b72` (it was `#9f5d43`, contrast 2.9 to 3.6; the minimum
   is 4.5). One theme color, `--text-color-primary`, covers links, the current menu item, icons and
   the site name. Buttons, borders and the light theme keep their rust.
2. **A new visitor gets light,** whatever their device is set to. A saved choice of Light, Dark or
   System is kept. Anyone who never chose moves from dark to light.

## Proof

| What                                                                 | Proved by                              |
| -------------------------------------------------------------------- | -------------------------------------- |
| Rust text is readable on every surface and rust tint, in both themes | `theme-contrast.test.ts`               |
| The color reaches the page, and buttons keep theirs                  | `theme.smoke.spec.ts`                  |
| A new visitor gets light, also with storage blocked                  | `theme.test.ts`, `theme.smoke.spec.ts` |
| A saved Dark survives a reload and is set before the app's code runs | `theme.smoke.spec.ts`                  |

## Review decisions

- Codex, 2026-12-24, in two reviews: said Tailwind doesn't use `--text-color-primary` for `text-primary`, so the
  new color wouldn't show. **Not accepted:** the production CSS has
  `.text-primary{color:var(--text-color-primary)}`, and the browser test reads the new color from
  the page.
