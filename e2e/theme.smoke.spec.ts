import { expect, test, type Page } from "@playwright/test";

import { FAKE_BACKEND_PATTERN } from "./fake-backend";

const LIGHT_BACKGROUND = "rgb(247, 243, 238)";
const DARK_BACKGROUND = "rgb(18, 20, 22)";

test.beforeEach(async ({ page }) => {
  await page.route(FAKE_BACKEND_PATTERN, (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: "{}" }),
  );
});

async function chooseTheme(page: Page, name: "Light" | "Dark" | "System") {
  await expect(page.getByPlaceholder("you@example.com")).toBeVisible({ timeout: 15_000 });
  await page.getByRole("button", { name: "Theme" }).click();
  await page.getByRole("menuitemradio", { name }).click();
}

const expectBackground = (page: Page, color: string) =>
  expect(page.locator("body")).toHaveCSS("background-color", color);

test("a new visitor sees dark, even on a light device", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/auth");
  await expectBackground(page, DARK_BACKGROUND);
});

test("choosing Light applies at once and survives a reload", async ({ page }) => {
  await page.goto("/auth");
  await chooseTheme(page, "Light");
  await expectBackground(page, LIGHT_BACKGROUND);

  await page.reload();
  await expectBackground(page, LIGHT_BACKGROUND);
  await expect(page.getByPlaceholder("you@example.com")).toBeVisible({ timeout: 15_000 });
  await page.getByRole("button", { name: "Theme" }).click();
  await expect(page.getByRole("menuitemradio", { name: "Light" })).toBeChecked();
});

test("System follows the device, including while the page is open", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/auth");
  await chooseTheme(page, "System");
  await expectBackground(page, LIGHT_BACKGROUND);

  await page.emulateMedia({ colorScheme: "dark" });
  await expectBackground(page, DARK_BACKGROUND);
});

test("the saved theme is set before the app's code runs", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("tsc_theme", "light"));
  await page.route("**/*", (route) =>
    route.request().resourceType() === "script" ? route.abort() : route.fallback(),
  );
  await page.goto("/auth");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expectBackground(page, LIGHT_BACKGROUND);
});

test("a saved theme causes no mismatch when the app takes over the page", async ({ page }) => {
  const problems: string[] = [];
  page.on("console", (message) => {
    if (/hydrat|did not match|didn't match/i.test(message.text())) problems.push(message.text());
  });
  await page.addInitScript(() => localStorage.setItem("tsc_theme", "light"));
  await page.goto("/auth");
  await expect(page.getByPlaceholder("you@example.com")).toBeVisible({ timeout: 15_000 });
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  expect(problems).toEqual([]);
});

for (const [theme, mutedText] of [
  ["light", "rgb(107, 98, 91)"],
  ["dark", "rgb(146, 151, 150)"],
] as const) {
  test(`example text in empty fields is readable in the ${theme} theme`, async ({ page }) => {
    await page.addInitScript((saved) => localStorage.setItem("tsc_theme", saved), theme);
    await page.goto("/auth");
    const color = await page
      .getByPlaceholder("you@example.com")
      .evaluate((field) => getComputedStyle(field, "::placeholder").color);
    expect(color).toBe(mutedText);
  });
}
