import { createShopOnTrial, expect, fillSignIn, test } from "./helpers";

test("the setup tour darkens the page around a section, not the section itself", async ({
  page,
}) => {
  const shop = await createShopOnTrial();
  await page.goto("/auth?next=/owner");
  await fillSignIn(page, shop.owner.email);
  const tour = page.getByRole("dialog", { name: "Setup tour" });
  await expect(tour).toBeVisible();

  await expect(tour.getByTestId("tour-highlight")).toBeVisible();
  await expect(tour.getByRole("button", { name: "Close tour" })).toHaveCSS(
    "background-color",
    "rgba(0, 0, 0, 0)",
  );
});
