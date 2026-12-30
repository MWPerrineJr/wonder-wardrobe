import type { Page } from "@playwright/test";

import { createShopOnTrial, expect, fillSignIn, test } from "./helpers";

const SIDEWAYS = { width: 750, height: 340 };
const UPRIGHT = { width: 390, height: 700 };
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15";
const CHROME = `${IPHONE} (KHTML, like Gecko) CriOS/155.0.0.0 Mobile/15E148 Safari/604.1`;
const SAFARI = `${IPHONE} (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1`;

const scrolled = (page: Page) =>
  page.evaluate(() => ({ page: Math.round(scrollY), body: Math.round(document.body.scrollTop) }));

/** Until the page is ready, a scroll would be undone when the app takes over. */
async function open(page: Page, path: string) {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
}

async function scrollDown(page: Page, by: number) {
  await page.mouse.move(300, 200);
  await page.mouse.wheel(0, by);
}

test.describe("in Chrome on an iPhone", () => {
  test.use({ userAgent: CHROME, viewport: SIDEWAYS });

  test("held sideways, the content scrolls and the page itself never moves", async ({ page }) => {
    await open(page, "/terms");
    await scrollDown(page, 600);
    await expect.poll(() => scrolled(page)).toEqual({ page: 0, body: 600 });
    await scrollDown(page, 1_000_000);
    await expect(page.getByRole("contentinfo")).toBeInViewport();
    await scrollDown(page, -1_000_000);
    await expect(page.getByRole("banner")).toBeInViewport({ ratio: 1 });
  });

  test("another page opens at its top, and going back returns to the same place", async ({
    page,
  }) => {
    await open(page, "/terms");
    await scrollDown(page, 1_000_000);
    await expect.poll(async () => (await scrolled(page)).body).toBeGreaterThan(600);
    const before = (await scrolled(page)).body;
    await page
      .getByRole("contentinfo")
      .getByRole("link", { name: /privacy/i })
      .click();
    await expect(page).toHaveURL("/privacy");
    await expect.poll(() => scrolled(page)).toEqual({ page: 0, body: 0 });
    await page.goBack();
    await expect(page).toHaveURL("/terms");
    await expect.poll(async () => (await scrolled(page)).body).toBe(before);
  });

  test("a dialog keeps the page where it was", async ({ page }) => {
    const shop = await createShopOnTrial();
    await page.goto("/auth?next=/owner");
    await fillSignIn(page, shop.owner.email);
    await page.getByRole("button", { name: "Skip tour" }).click();
    await page.getByRole("tab", { name: "Sales", exact: true }).click();
    const newSale = page.getByRole("button", { name: "New sale" });
    await newSale.scrollIntoViewIfNeeded();
    await scrollDown(page, 60);
    await expect.poll(async () => (await scrolled(page)).body).toBeGreaterThan(0);
    await expect(newSale).toBeInViewport({ ratio: 1 });
    const before = await scrolled(page);
    await newSale.click();
    await expect(page.getByRole("dialog").getByText("New sale")).toBeInViewport();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(await scrolled(page)).toEqual(before);
  });

  test("held upright, the page scrolls as usual", async ({ page }) => {
    await page.setViewportSize(UPRIGHT);
    await open(page, "/terms");
    await scrollDown(page, 600);
    await expect.poll(() => scrolled(page)).toEqual({ page: 600, body: 0 });
  });
});

test.describe("in Safari on an iPhone", () => {
  test.use({ userAgent: SAFARI, viewport: SIDEWAYS });

  test("held sideways, the page scrolls as usual", async ({ page }) => {
    await open(page, "/terms");
    await scrollDown(page, 600);
    await expect.poll(() => scrolled(page)).toEqual({ page: 600, body: 0 });
  });
});
