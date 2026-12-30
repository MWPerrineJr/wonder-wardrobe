import type { Page } from "@playwright/test";

import { admin, createShopOnTrial, expect, fillSignIn, test } from "./helpers";

const PHONE = { width: 375, height: 812 };
const COMPUTER = { width: 1280, height: 800 };
/** Phones held sideways, and the widths around the one where the links appear. */
const SIDEWAYS_WIDTHS = [667, 767, 768, 812, 844, 932];
const OWNER_LINKS = ["Dashboard", "Analytics", "Feedback", "Billing", "Contact"];
/** In the same order as their links. */
const PAGES = [
  "/owner",
  "/owner/analytics",
  "/owner/feedback",
  "/owner/subscribe",
  "/owner/contact",
];

async function signIn(page: Page, { staff }: { staff: boolean }) {
  const shop = await createShopOnTrial();
  if (staff) {
    const role = await admin.from("user_roles").insert({ user_id: shop.owner.id, role: "admin" });
    if (role.error) throw role.error;
  }
  await page.goto("/auth?next=/owner");
  await fillSignIn(page, shop.owner.email);
  await page.getByRole("button", { name: "Skip tour" }).click();
}

const topLinks = (page: Page) => page.getByRole("banner").getByRole("navigation").getByRole("link");

async function openAccountMenu(page: Page) {
  await page.getByRole("button", { name: "Account menu" }).click();
  await expect(page.getByRole("menuitem", { name: "Sign out" })).toBeVisible();
}

test("on a phone, the account menu reaches every owner page", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await signIn(page, { staff: false });
  for (const path of PAGES) {
    await page.goto(path);
    await openAccountMenu(page);
    for (const name of ["Owner dashboard", "Analytics", "Feedback", "Shop billing", "Contact"]) {
      await expect.soft(page.getByRole("menuitem", { name }), `${name} on ${path}`).toBeVisible();
    }
    await expect(page.getByRole("menuitem", { name: /Support|Diagnostics/ })).toHaveCount(0);
  }
  for (const [name, path] of [
    ["Analytics", "/owner/analytics"],
    ["Feedback", "/owner/feedback"],
    ["Contact", "/owner/contact"],
  ] as const) {
    await page.goto("/owner");
    await openAccountMenu(page);
    await page.getByRole("menuitem", { name }).click();
    await expect(page).toHaveURL(path);
  }
});

test("on a computer, every owner page has the same links, and marks its own", async ({ page }) => {
  await page.setViewportSize(COMPUTER);
  await signIn(page, { staff: false });
  for (const [i, path] of PAGES.entries()) {
    await page.goto(path);
    await expect(topLinks(page), path).toHaveText(OWNER_LINKS);
    await expect(page.locator('header nav [aria-current="page"]'), path).toHaveText(
      OWNER_LINKS[i]!,
    );
  }
  // They're in the bar already.
  await openAccountMenu(page);
  await expect(page.getByRole("menuitem", { name: "Analytics" })).toBeHidden();
});

test("staff also reach Support and Diagnostics, on a computer and a phone", async ({ page }) => {
  await signIn(page, { staff: true });
  await page.goto("/owner/analytics");
  await expect(topLinks(page)).toHaveText([...OWNER_LINKS, "Support", "Diagnostics"]);
  await page.setViewportSize(PHONE);
  await openAccountMenu(page);
  await expect(page.getByRole("menuitem", { name: "Diagnostics" })).toBeVisible();
  await page.getByRole("menuitem", { name: "Support" }).click();
  await expect(page).toHaveURL("/owner/support");
});

test("pages for clients don't list the owner pages", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await signIn(page, { staff: false });
  await page.goto("/owners");
  await openAccountMenu(page);
  await expect(page.getByRole("menuitem", { name: "Analytics" })).toHaveCount(0);
});

test("the top bar fits a phone held sideways, also with the staff links", async ({ page }) => {
  await signIn(page, { staff: true });
  for (const path of [...PAGES, "/owner/support", "/owner/diagnostics"]) {
    await page.goto(path);
    await expect(page.getByRole("button", { name: "Account menu" })).toBeVisible();
    // The icon font is blocked in tests, so each icon would be as wide as its name.
    await page.addStyleTag({
      content: ".material-symbols-outlined { display: inline-block; width: 1em; overflow: hidden }",
    });
    for (const width of SIDEWAYS_WIDTHS) {
      await page.setViewportSize({ width, height: PHONE.width });
      const right = await page
        .getByRole("button", { name: "Account menu" })
        .evaluate((button) => button.getBoundingClientRect().right);
      expect.soft(right, `${path} at ${width} px`).toBeLessThanOrEqual(width);
    }
  }
});
