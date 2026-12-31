import type { Page } from "@playwright/test";

import { admin, callServerFn, createShopOnTrial, createUser, expect, fillSignIn } from "./helpers";
import { injectFault, runJob, sendSubscriptionEvent, stripeCalls, test } from "./helpers";
import type { TestShop } from "./helpers";

const OWNER_FUNCTIONS = "/src/lib/owner.functions.ts";

/** Each time the app changed how many barbers a shop's plan is for. */
const planChanges = (shop: TestShop) =>
  stripeCalls(
    (c) => c.path === `subscriptions/${shop.subscriptionId}` && "items[0][quantity]" in c.params,
  ).map(({ params }) => [Number(params["items[0][quantity]"]), params["proration_behavior"]]);

async function addBarber(shopId: string, name: string, fields: { is_active?: boolean } = {}) {
  const { data, error } = await admin
    .from("providers")
    .insert({ shop_id: shopId, display_name: name, ...fields })
    .select("id")
    .single();
  if (error) throw error;
  return data.id;
}

async function openTeam(page: Page, shop: TestShop) {
  await page.goto("/auth?next=/owner");
  await fillSignIn(page, shop.owner.email);
  await page.getByRole("button", { name: "Skip tour" }).click();
  await page.getByRole("tab", { name: "Team" }).click();
}

async function submitBarber(page: Page, name: string) {
  await page.getByLabel("Provider name").fill(name);
  await page.getByRole("button", { name: "Add provider" }).click();
}

const paidPlan = (shop: TestShop, price?: "analytics_yearly") =>
  sendSubscriptionEvent({
    shopId: shop.id,
    subscriptionId: shop.subscriptionId,
    status: "active",
    price,
  });

test("adding a barber shows the new total first and changes the bill once", async ({ page }) => {
  const shop = await createShopOnTrial();
  await paidPlan(shop);
  await openTeam(page, shop);
  const dialog = page.getByRole("alertdialog");

  await submitBarber(page, "Ana");
  await expect(dialog).toContainText("Add Ana to your plan?");
  await expect(dialog).toContainText("from 1 barber to 2 barbers");
  await expect(dialog).toContainText("$240 / month instead of $120 / month");
  await expect(dialog).toContainText("on your next bill");
  await dialog.getByRole("button", { name: "Not now" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("Ana", { exact: true })).toHaveCount(0);
  expect(planChanges(shop)).toEqual([]);

  await submitBarber(page, "Ana");
  await dialog.getByRole("button", { name: "Add to plan" }).click();
  await expect(page.getByText("Ana", { exact: true })).toBeVisible();
  expect(planChanges(shop)).toEqual([[2, "create_prorations"]]);

  await page.goto("/owner/subscribe");
  await expect(page.getByText("2 barbers: $240 / month")).toBeVisible();
});

test("nobody can be added before the team has loaded", async ({ page }) => {
  const shop = await createShopOnTrial();
  await page.goto("/auth?next=/owner");
  await fillSignIn(page, shop.owner.email);
  await page.getByRole("button", { name: "Skip tour" }).click();
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/_serverFn/**", async (route) => {
    await held;
    await route.continue();
  });
  await page.getByRole("tab", { name: "Team" }).click();
  await expect(page.getByRole("heading", { name: "Team", exact: true })).toBeVisible();
  await expect(page.getByLabel("Provider name")).toHaveCount(0);
  release();
  await expect(page.getByLabel("Provider name")).toBeVisible();
});

test("a yearly plan says the card is charged now, and charges it", async ({ page }) => {
  const shop = await createShopOnTrial();
  await paidPlan(shop, "analytics_yearly");
  await openTeam(page, shop);
  await submitBarber(page, "Ana");
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText("$2,000 / year instead of $1,000 / year");
  await expect(dialog).toContainText("Your card is charged now");
  await dialog.getByRole("button", { name: "Add to plan" }).click();
  await expect(page.getByText("Ana", { exact: true })).toBeVisible();
  expect(planChanges(shop)).toEqual([[2, "always_invoice"]]);
});

test("a yearly plan on its free trial isn't charged for an added barber", async ({ page }) => {
  const shop = await createShopOnTrial();
  injectFault("plan-on-trial", shop.subscriptionId);
  await sendSubscriptionEvent({
    shopId: shop.id,
    subscriptionId: shop.subscriptionId,
    price: "analytics_yearly",
  });
  await openTeam(page, shop);
  await submitBarber(page, "Ana");
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText("Nothing is charged until your free trial ends");
  await dialog.getByRole("button", { name: "Add to plan" }).click();
  await expect(page.getByText("Ana", { exact: true })).toBeVisible();
  expect(planChanges(shop)).toEqual([[2, "create_prorations"]]);
});

test("stopping bookings lowers the bill, and starting again asks first", async ({ page }) => {
  const shop = await createShopOnTrial();
  await addBarber(shop.id, "Ana");
  await openTeam(page, shop);
  await page.getByRole("button", { name: "Stop bookings for Ana" }).click();
  await expect(page.getByRole("button", { name: "Take bookings for Ana" })).toBeVisible();
  // The fake plan starts at one barber, so only going back to two changes it.
  await page.getByRole("button", { name: "Take bookings for Ana" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText("Nothing is charged until your free trial ends");
  await dialog.getByRole("button", { name: "Add to plan" }).click();
  await expect(page.getByRole("button", { name: "Stop bookings for Ana" })).toBeVisible();
  expect(planChanges(shop)).toEqual([[2, "create_prorations"]]);

  await page.getByRole("button", { name: "Stop bookings for Ana" }).click();
  await expect(page.getByRole("button", { name: "Take bookings for Ana" })).toBeVisible();
  expect(planChanges(shop)).toEqual([
    [2, "create_prorations"],
    [1, "create_prorations"],
  ]);
});

test("the server refuses a bigger bill the owner hasn't agreed to", async ({ page }) => {
  const shop = await createShopOnTrial();
  const paused = await addBarber(shop.id, "Ana", { is_active: false });
  await openTeam(page, shop);
  const add = (agreedBarbers?: number) =>
    callServerFn(page, OWNER_FUNCTIONS, "createProvider", {
      shopId: shop.id,
      displayName: "Ben",
      agreedBarbers,
    });
  const start = (agreedBarbers?: number) =>
    callServerFn(page, OWNER_FUNCTIONS, "updateProvider", {
      providerId: paused,
      isActive: true,
      agreedBarbers,
    });
  for (const attempt of [add, start])
    for (const agreed of [undefined, 1, 3])
      expect(await attempt(agreed)).toMatch(/^threw .*2 barbers at \$240 \/ month/);

  const { data } = await admin.from("providers").select("is_active").eq("shop_id", shop.id);
  expect(data!.filter((p) => p.is_active)).toHaveLength(1);
  expect(data).toHaveLength(2);
  expect(planChanges(shop)).toEqual([]);
  expect(await start(2)).toMatch(/^returned /);
  expect(planChanges(shop)).toEqual([[2, "create_prorations"]]);
});

test("a team change never bills a shop with lifetime access or no plan", async ({ page }) => {
  const shop = await createShopOnTrial();
  const granted = await admin.from("comp_grants").insert({ shop_id: shop.id });
  if (granted.error) throw granted.error;
  await openTeam(page, shop);
  await submitBarber(page, "Ana");
  await expect(page.getByText("Ana", { exact: true })).toBeVisible();

  await admin.from("comp_grants").delete().eq("shop_id", shop.id);
  await admin.from("subscriptions").update({ status: "canceled" }).eq("shop_id", shop.id);
  await page.reload();
  await page.getByRole("tab", { name: "Team" }).click();
  await submitBarber(page, "Ben");
  await expect(page.getByText("Ben", { exact: true })).toBeVisible();
  expect(planChanges(shop)).toEqual([]);
});

test("the first barber to take bookings is already paid for", async ({ page }) => {
  const shop = await createShopOnTrial();
  await openTeam(page, shop);
  await page.getByRole("button", { name: "Stop bookings for Test Provider" }).click();
  await page.getByRole("button", { name: "Take bookings for Test Provider" }).click();
  await expect(page.getByRole("button", { name: "Stop bookings for Test" })).toBeVisible();
  expect(planChanges(shop)).toEqual([]);
});

test("the daily check corrects a bill that couldn't be changed", async ({ page }) => {
  const shop = await createShopOnTrial();
  injectFault("plan-unreachable", shop.subscriptionId);
  await openTeam(page, shop);
  await submitBarber(page, "Ana");
  await page.getByRole("button", { name: "Add to plan" }).click();
  // The barber is saved all the same.
  await expect(page.getByText("Ana", { exact: true })).toBeVisible();
  expect(planChanges(shop)).toEqual([]);

  injectFault("plan-reachable-again", shop.subscriptionId);
  await runJob("shop-lifecycle");
  expect(planChanges(shop)).toEqual([[2, "create_prorations"]]);
});

test("a plan that starts with too few barbers is corrected straight away", async () => {
  const shop = await createShopOnTrial();
  await addBarber(shop.id, "Ana");
  await sendSubscriptionEvent({
    shopId: shop.id,
    subscriptionId: shop.subscriptionId,
    barbers: 1,
  });
  expect(planChanges(shop)).toEqual([[2, "create_prorations"]]);
});

test("a barber who deletes their account comes off the shop's bill", async ({ page }) => {
  const shop = await createShopOnTrial();
  const barber = await createUser("customer");
  const id = await addBarber(shop.id, "Ana");
  await admin.from("providers").update({ user_id: barber.id }).eq("id", id);
  await sendSubscriptionEvent({
    shopId: shop.id,
    subscriptionId: shop.subscriptionId,
    barbers: 1,
  });
  await page.goto("/auth?next=/account");
  await fillSignIn(page, barber.email);
  await expect(page.getByRole("button", { name: "Delete my account" })).toBeVisible();
  await callServerFn(page, "/src/lib/account.functions.ts", "deleteMyAccount", {
    confirmation: "DELETE",
  });
  expect(planChanges(shop)).toEqual([
    [2, "create_prorations"],
    [1, "create_prorations"],
  ]);
});
