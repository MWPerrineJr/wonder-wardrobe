import assert from "node:assert/strict";
import { test } from "node:test";

import { parseThemeChoice, THEME_SCRIPT, THEME_STORAGE_KEY, themeFor } from "./theme.ts";

test("a new visitor, or an unknown saved value, gets light", () => {
  for (const saved of [null, "", "sepia"]) assert.equal(parseThemeChoice(saved), "light");
});

test("a saved choice is kept", () => {
  for (const saved of ["light", "dark", "system"]) assert.equal(parseThemeChoice(saved), saved);
});

test("only System looks at the device", () => {
  assert.equal(themeFor("system", true), "light");
  assert.equal(themeFor("system", false), "dark");
  assert.equal(themeFor("dark", true), "dark");
  assert.equal(themeFor("light", false), "light");
});

/** Runs the page-head script against a pretend browser and returns the theme it set. */
function runHeadScript(readSaved: (key: string) => string | null, deviceIsLight: boolean) {
  const dataset: { theme?: string } = {};
  new Function("localStorage", "matchMedia", "document", THEME_SCRIPT)(
    { getItem: readSaved },
    () => ({ matches: deviceIsLight }),
    { documentElement: { dataset } },
  );
  return dataset.theme;
}

test("the page-head script follows the same rule", () => {
  for (const saved of [null, "sepia", "light", "dark", "system"]) {
    for (const deviceIsLight of [true, false]) {
      const readSaved = (key: string) => (key === THEME_STORAGE_KEY ? saved : null);
      assert.equal(
        runHeadScript(readSaved, deviceIsLight),
        themeFor(parseThemeChoice(saved), deviceIsLight),
        `saved ${saved}, device ${deviceIsLight ? "light" : "dark"}`,
      );
    }
  }
});

test("the page-head script stays light when storage is blocked", () => {
  const blocked = () => {
    throw new Error("blocked");
  };
  assert.equal(runHeadScript(blocked, false), "light");
});
