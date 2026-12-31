import { expect, test } from "@playwright/test";

import { FAKE_BACKEND_PATTERN } from "./fake-backend";

/**
 * Public auth screens only. Shop listing, booking, Checkout, refunds, and
 * signed-in owner/provider flows need a live Supabase project and Stripe
 * sandbox; those stay out of CI until E2E_FULL is wired to that environment.
 */
test.beforeEach(async ({ page }) => {
  await page.route(FAKE_BACKEND_PATTERN, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: "{}",
    });
  });
});

test.describe("public auth screens", () => {
  test("sign-in form is reachable", async ({ page }) => {
    await page.goto("/auth");
    await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
    await expect(page.getByPlaceholder("you@example.com")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByPlaceholder("••••••••")).toBeVisible();
    await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Create an account" })).toBeVisible();
  });

  test("sign-up form is reachable", async ({ page }) => {
    await page.goto("/auth?mode=sign_up");
    await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
    await expect(page.getByPlaceholder("Your name")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole("button", { name: "Create account" })).toBeVisible();
  });

  test("signing up with an address that has an account offers a way back in", async ({ page }) => {
    // Supabase answers a taken address like a new one, but sends no email.
    await page.route("**/auth/v1/signup**", (route) =>
      route.fulfill({
        json: {
          id: "11111111-1111-4111-8111-111111111111",
          email: "taken@example.com",
          identities: [],
        },
      }),
    );
    let resetFor: string | undefined;
    await page.route("**/auth/v1/recover**", async (route) => {
      resetFor = route.request().postDataJSON()?.email;
      await route.fulfill({ json: {} });
    });

    await page.goto("/auth?mode=sign_up");
    await page.getByPlaceholder("Your name").fill("Test Person");
    await page.getByPlaceholder("you@example.com").fill("taken@example.com");
    await page.getByPlaceholder("••••••••").fill("test-password");
    await page.getByRole("button", { name: "Create account" }).click();

    await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
    await expect(page.getByText(/you may already have an account/i)).toBeVisible();
    await page.getByRole("button", { name: "reset your password" }).click();
    await expect(page.getByText("Password reset link sent. Check your inbox.")).toBeVisible();
    expect(resetFor).toBe("taken@example.com");

    await page.getByRole("button", { name: "Back to sign in" }).click();
    await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  });

  test("reset-password rejects a missing recovery session", async ({ page }) => {
    await page.goto("/reset-password");
    await expect(page.getByRole("heading", { name: "Set a new password" })).toBeVisible();
    await expect(page.getByText(/invalid or has expired/i)).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole("link", { name: "Back to sign in" })).toBeVisible();
  });
});
