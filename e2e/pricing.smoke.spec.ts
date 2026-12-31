import { expect, test } from "@playwright/test";

import { FAKE_BACKEND_PATTERN } from "./fake-backend";

test.beforeEach(async ({ page }) => {
  await page.route(FAKE_BACKEND_PATTERN, (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: "{}" }),
  );
});

test("the pricing page works out the total for a shop", async ({ page }) => {
  await page.goto("/pricing");
  const total = page.getByRole("status");
  const fewer = page.getByRole("button", { name: "One barber fewer" });
  const more = page.getByRole("button", { name: "One barber more" });
  await expect(total).toContainText("1 barber: $120 / month or $1,000 / year");
  await expect(fewer).toBeDisabled();

  // Until the page's script is running, a click does nothing.
  await expect(async () => {
    await more.click();
    await expect(total).toContainText("2 barbers", { timeout: 500 });
  }).toPass();
  await more.click();
  await expect(total).toContainText("3 barbers: $360 / month or $3,000 / year");
  await fewer.click();
  await expect(total).toContainText("2 barbers: $240 / month or $2,000 / year");
});
