import { admin, createShopOnTrial, expect, test } from "./helpers";

// Spec R28: a test shop opens only on the preview. This address uses
// PAYMENTS_ENV, as the live site does, so a test shop's page and sitemap entry
// don't show here, while a real shop's do.
test("a test shop's page doesn't open on a live address", async ({ page }) => {
  const realShop = await createShopOnTrial();
  const testShop = await createShopOnTrial();
  const { error } = await admin.from("shops").update({ is_test: true }).eq("id", testShop.id);
  if (error) throw new Error(error.message);

  await test.step("a real shop's page opens", async () => {
    await page.goto(`/shop/${realShop.slug}`);
    await expect(page.getByRole("heading", { level: 1, name: realShop.name })).toBeVisible();
  });

  await test.step("the test shop's page says it isn't available, as an offline shop's does", async () => {
    await page.goto(`/shop/${testShop.slug}`);
    await expect(page.getByRole("heading", { name: "Shop not available" })).toBeVisible();
    await expect(page.getByText(testShop.name)).toHaveCount(0);
  });

  await test.step("the sitemap lists the real shop only", async () => {
    const response = await page.request.get("/sitemap.xml");
    expect(response.ok()).toBe(true);
    const sitemap = await response.text();
    expect(sitemap).toContain(`/shop/${realShop.slug}<`);
    expect(sitemap).not.toContain(`/shop/${testShop.slug}<`);
  });
});
