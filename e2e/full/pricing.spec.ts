import { expect, test } from "./helpers";

const COMPUTER = { width: 1280, height: 800 };
const PHONE = { width: 375, height: 812 };

for (const [device, viewport] of [
  ["a computer", COMPUTER],
  ["a phone", PHONE],
] as const) {
  test(`the home page leads to the price on ${device}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/");
    const links = page.getByRole("link", { name: "Pricing", exact: true });
    await links.locator("visible=true").first().click();
    await expect(page).toHaveURL("/pricing");
    await expect(page.getByRole("heading", { level: 1, name: "One simple price" })).toBeVisible();
    await expect(page.getByText("$120 / month", { exact: true })).toBeVisible();
    const extraWidth = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(extraWidth, "the page scrolls sideways").toBe(0);
  });
}

test("the pricing page is in the sitemap", async ({ page }) => {
  const sitemap = await (await page.request.get("/sitemap.xml")).text();
  expect(sitemap).toContain("/pricing<");
});
