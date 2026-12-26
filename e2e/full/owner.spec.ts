import { admin, createShopOnTrial, expect, fillSignIn, fillSignUp, loginExists } from "./helpers";
import { autoRenewSwitch, sendSubscriptionEvent, stripeCalls, termsBox } from "./helpers";
import { test, uniqueEmail } from "./helpers";

test("a new owner opens a shop, starts a trial and controls auto-renew", async ({ page }) => {
  const slug = `journey-${Date.now()}`;

  await test.step("sign up and land on shop setup", async () => {
    await page.goto("/onboarding/owner");
    await fillSignUp(page, uniqueEmail("new-owner"), "Olive Owner");
    await expect(page.getByRole("heading", { name: "Set up your shop" })).toBeVisible();
  });

  await test.step("create the shop", async () => {
    await page.getByPlaceholder("The Sharp Edge").fill("Journey Shop");
    await page.getByPlaceholder("the-sharp-edge").fill(slug);
    await page.locator('button[type="submit"]').click();
    await expect(page).toHaveURL("/owner/subscribe");
  });

  await test.step("the shop is offline before a plan is chosen", async () => {
    const visitor = await page.context().newPage();
    await visitor.goto(`/shop/${slug}`);
    await expect(visitor.getByRole("heading", { name: "Shop not available" })).toBeVisible();
    await visitor.close();
  });

  const { data: shop } = await admin.from("shops").select("id").eq("slug", slug).single();
  const shopId = shop!.id;
  const subscriptionId = `sub_${slug}`;

  await test.step("checkout shows the auto-renew terms and a 30-day trial", async () => {
    await expect(page.getByText(/free for 30 days/)).toBeVisible();
    await page
      .getByRole("button", { name: /Start free trial/ })
      .first()
      .click();
    await expect(page.getByText("Auto-renew is on for this plan")).toBeVisible();
    await expect(page.getByText(/Payments are non-refundable/)).toBeVisible();
    await termsBox(page).check();
    await expect
      .poll(() => stripeCalls((c) => c.params["metadata[shop_id]"] === shopId).map((c) => c.path))
      .toContain("checkout/sessions");
    const checkout = stripeCalls(
      (c) => c.path === "checkout/sessions" && c.params["metadata[shop_id]"] === shopId,
    )[0]!;
    // 30 days plus the extra day, so Stripe shows "30 days free".
    const trialDays =
      (Number(checkout.params["subscription_data[trial_end]"]) - Date.now() / 1000) / 86_400;
    expect(trialDays).toBeGreaterThan(30);
    expect(trialDays).toBeLessThanOrEqual(31);
  });

  await test.step("the trial puts the shop online", async () => {
    await sendSubscriptionEvent({ shopId, subscriptionId });
    await page.goto("/owner/subscribe");
    await expect(autoRenewSwitch(page)).toBeChecked();
    await expect(page.getByText(/Trial ends .*, then renews at/)).toBeVisible();

    const visitor = await page.context().newPage();
    await visitor.goto(`/shop/${slug}`);
    await expect(visitor.getByText("Journey Shop").first()).toBeVisible();
    await visitor.close();
  });

  const renewalChanges = () =>
    stripeCalls((c) => c.path === `subscriptions/${subscriptionId}`).map(
      (c) => c.params["cancel_at_period_end"],
    );

  const dialog = page.getByRole("alertdialog");

  await test.step("keeping auto-renew on changes nothing", async () => {
    await autoRenewSwitch(page).click();
    await dialog.getByRole("button", { name: "Keep auto-renew on" }).click();
    await expect(autoRenewSwitch(page)).toBeChecked();
    expect(renewalChanges()).toEqual([]);
  });

  // Stripe's message never arrives in these two steps: the app's own save has to be enough.
  await test.step("turn auto-renew off", async () => {
    await autoRenewSwitch(page).click();
    await dialog.getByRole("button", { name: "Turn off auto-renew" }).click();
    await expect.poll(renewalChanges).toEqual(["true"]);
    await expect(autoRenewSwitch(page)).not.toBeChecked();
    await page.reload();
    await expect(autoRenewSwitch(page)).not.toBeChecked();
    await expect(page.getByText(/Ends on .*, no further charges/)).toBeVisible();
  });

  await test.step("turn auto-renew back on", async () => {
    await autoRenewSwitch(page).click();
    await expect.poll(renewalChanges).toEqual(["true", "false"]);
    await expect(autoRenewSwitch(page)).toBeChecked();
    await page.reload();
    await expect(autoRenewSwitch(page)).toBeChecked();
  });
});

test("deleting an owner account deletes the shop and cancels its subscription", async ({
  page,
}) => {
  const shop = await createShopOnTrial();

  await page.goto("/account");
  await fillSignIn(page, shop.owner.email);
  await page.getByRole("button", { name: "Delete my account" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog.getByText(shop.name)).toBeVisible();

  const confirm = dialog.getByRole("button", { name: "Delete my account" });
  await expect(confirm).toBeDisabled();
  await dialog.getByLabel("Type DELETE to confirm").fill("DELETE");
  await confirm.click();
  await expect(page.getByText("Your account has been deleted.")).toBeVisible();

  const cancellations = stripeCalls(
    (c) => c.method === "DELETE" && c.path === `subscriptions/${shop.subscriptionId}`,
  );
  expect(cancellations).toHaveLength(1);
  const { data: remaining } = await admin.from("shops").select("id").eq("id", shop.id);
  expect(remaining).toEqual([]);
  expect(await loginExists(shop.owner.id)).toBe(false);
});

test("saved payment settings are still there after switching tabs", async ({ page }) => {
  const shop = await createShopOnTrial();
  await page.goto("/auth?next=/owner");
  await fillSignIn(page, shop.owner.email);
  await page.getByRole("button", { name: "Skip tour" }).click();
  await page.getByRole("tab", { name: "Payments", exact: true }).click();
  await page.getByRole("radio", { name: /deposit/i }).check();
  await page.getByRole("button", { name: "Save prepayment settings" }).click();
  await expect(page.getByText("Prepayment settings saved.")).toBeVisible();

  await page.getByRole("tab", { name: "Links", exact: true }).click();
  await page.getByRole("tab", { name: "Payments", exact: true }).click();
  await expect(page.getByRole("radio", { name: /deposit/i })).toBeChecked();
});
