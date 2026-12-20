import { expect, test, type Page } from "@playwright/test";

import { fakeAuth, submitSignIn } from "./fake-auth";

const GUARDED_PAGE = "/onboarding/owner";

async function signInFromHome(page: Page) {
  await page.goto("/auth");
  await submitSignIn(page);
  await expect(page).toHaveURL("/");
}

test.describe("sign-in redirects", () => {
  test("signing in returns you to the page you asked for", async ({ page }) => {
    await fakeAuth(page);
    await page.goto(GUARDED_PAGE);
    await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();

    await submitSignIn(page);

    await expect(page.getByRole("heading", { name: "Set up your shop" })).toBeVisible();
    await expect(page).toHaveURL(GUARDED_PAGE);
  });

  test("a deleted account's old login shows the sign-in form", async ({ page }) => {
    const auth = await fakeAuth(page);
    await signInFromHome(page);

    auth.setUserCheck("deleted");
    await page.goto(GUARDED_PAGE);

    await expect(page.getByPlaceholder("you@example.com")).toBeVisible();
    await expect(page.getByText("You're already signed in")).toBeHidden();
  });

  test("a login-service outage offers a retry and keeps you signed in", async ({ page }) => {
    const auth = await fakeAuth(page);
    await signInFromHome(page);

    auth.setUserCheck("unavailable");
    await page.goto(GUARDED_PAGE);
    const tryAgain = page.getByRole("button", { name: "Try again" });
    await expect(tryAgain).toBeVisible();

    auth.setUserCheck("accepted");
    await tryAgain.click();
    await expect(page.getByRole("heading", { name: "Set up your shop" })).toBeVisible();
  });

  test("an already signed-in visitor can continue to the page they asked for", async ({ page }) => {
    await fakeAuth(page);
    await signInFromHome(page);

    await page.goto(`/auth?next=${GUARDED_PAGE}`);
    await page.getByRole("button", { name: "Continue", exact: true }).click();

    await expect(page).toHaveURL(GUARDED_PAGE);
  });

  test("the Google sign-in test page shows its own content", async ({ page }) => {
    await fakeAuth(page);
    await page.goto("/auth/google-test");

    await expect(page.getByRole("heading", { name: /google/i })).toBeVisible();
  });
});
