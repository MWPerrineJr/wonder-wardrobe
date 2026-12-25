/** Light, dark or the device's own setting, remembered on this device (spec R30). */
export const THEME_CHOICES = ["light", "dark", "system"] as const;
export type ThemeChoice = (typeof THEME_CHOICES)[number];

export const THEME_STORAGE_KEY = "tsc_theme";
export const LIGHT_DEVICE_QUERY = "(prefers-color-scheme: light)";

/** What a visitor sees until they choose. */
export const DEFAULT_THEME_CHOICE: ThemeChoice = "light";

export function parseThemeChoice(saved: string | null): ThemeChoice {
  return THEME_CHOICES.find((choice) => choice === saved) ?? DEFAULT_THEME_CHOICE;
}

export function themeFor(choice: ThemeChoice, deviceIsLight: boolean): "light" | "dark" {
  if (choice === "system") return deviceIsLight ? "light" : "dark";
  return choice;
}

/**
 * The same rule as above, for the page head: it runs before the first paint, so a saved
 * dark theme never flashes light. It can't import anything; theme.test.ts keeps it in step.
 */
export const THEME_SCRIPT = `(() => {
  let saved = null;
  try { saved = localStorage.getItem("${THEME_STORAGE_KEY}"); } catch {}
  const dark = saved === "dark" || (saved === "system" && !matchMedia("${LIGHT_DEVICE_QUERY}").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
})();`;

export function readThemeChoice(): ThemeChoice {
  try {
    return parseThemeChoice(window.localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return DEFAULT_THEME_CHOICE;
  }
}

export function applyTheme(choice: ThemeChoice) {
  const deviceIsLight = window.matchMedia(LIGHT_DEVICE_QUERY).matches;
  document.documentElement.dataset.theme = themeFor(choice, deviceIsLight);
}

export function saveThemeChoice(choice: ThemeChoice) {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, choice);
  } catch {
    // Storage is blocked: the choice still applies until the page is reloaded.
  }
  applyTheme(choice);
}
