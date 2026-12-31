import { expect, test } from "@playwright/test";

import { FAKE_BACKEND_PATTERN } from "./fake-backend";

test.beforeEach(async ({ page }) => {
  await page.route(FAKE_BACKEND_PATTERN, (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: "{}" }),
  );
});

test("the pricing page shows one price and the fee, and nothing to work out", async ({ page }) => {
  await page.goto("/pricing");
  const main = page.getByRole("main");
  await expect(main.getByText("$120 / month per barber")).toBeVisible();
  await expect(
    main.getByText("Or $1,000 / year per barber, which saves $440 a year"),
  ).toBeVisible();
  await expect(main.getByText(/The processing fee is 2\.9% \+ 30¢ for each payment/)).toBeVisible();

  await expect(main.getByRole("button")).toHaveCount(0);
  await expect(main.getByRole("listitem")).toHaveCount(0);
  await expect(main).not.toContainText(/you receive|rent|\$50/i);
});
