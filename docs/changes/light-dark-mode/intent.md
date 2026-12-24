# Intent: light and dark mode

Branch: `light-dark-mode` · Author: Michael (owner) · Date: 2026-12-24 · Status: accepted
Source: agreed on 2026-12-23 (`daily-summary/2026-12-23.md`)

## Problem

The app is dark only. Some people find that hard to read, especially in a bright shop.

## Proposed outcome

Anyone can choose Light, Dark or System. Dark stays the default. The choice is remembered on
the device.

## Constraints

- No database change and no new dependencies.
- The dark look doesn't change.
- Text in light mode meets WCAG AA contrast.
- The page never flashes the wrong theme while loading.

## Not in this change

Emails (they follow the reader's mail app already), shops choosing their own colors, and
remembering the choice across devices.

## Success criteria

1. `scripts/check.sh` passes.
2. Every color has a light value, and text and chart colors are readable on it.
3. Light, Dark and System each work, survive a reload, and System follows the device.
4. A new visitor sees dark.
5. The saved theme is set before the page first appears.
6. Michael approves the light palette from screenshots before the switch is built.
