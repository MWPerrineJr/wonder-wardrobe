import { randomUUID } from "node:crypto";

import type { Page } from "@playwright/test";

import { admin, callServerFn, createShopOnTrial, expect, fillSignIn, injectFault } from "./helpers";
import { autoRenewSwitch, sendSubscriptionEvent, stripeCalls, termsBox } from "./helpers";
import { test, type TestShop } from "./helpers";
import { POLICIES_LAST_UPDATED } from "../../src/lib/legal";

const PHONE = { width: 375, height: 812 };
const OWNER_PAGES = [
  "/owner",
  "/owner/analytics",
  "/owner/feedback",
  "/owner/contact",
  "/owner/support",
];

async function signInAsOwner(page: Page): Promise<TestShop> {
  const shop = await createShopOnTrial();
  await page.goto("/auth?next=/owner");
  await fillSignIn(page, shop.owner.email);
  await page.getByRole("button", { name: "Skip tour" }).click();
  return shop;
}

test("every owner page links to Billing on a computer", async ({ page }) => {
  await signInAsOwner(page);
  for (const path of OWNER_PAGES) {
    await page.goto(path);
    await page.getByRole("navigation").getByRole("link", { name: "Billing", exact: true }).click();
    await expect(page, path).toHaveURL("/owner/subscribe");
    await expect(page.getByRole("heading", { name: "Billing", exact: true })).toBeVisible();
  }
});

test("every owner page reaches Billing on a phone", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await signInAsOwner(page);
  for (const path of OWNER_PAGES) {
    await page.goto(path);
    await page.getByRole("button", { name: "Account menu" }).click();
    await page.getByRole("menuitem", { name: "Shop billing" }).click();
    await expect(page, path).toHaveURL("/owner/subscribe");
  }
});

test("the Payments tab shows the shop's own plan and links to Billing", async ({ page }) => {
  const shop = await signInAsOwner(page);
  await page.getByRole("tab", { name: "Payments", exact: true }).click();
  const plan = page.getByRole("region", { name: "Your plan" });
  await expect(plan.getByText("Free trial")).toBeVisible();
  await expect(plan.getByText(/Trial ends .*, then renews at/)).toBeVisible();
  await plan.getByRole("link", { name: "Manage billing" }).click();
  await expect(page).toHaveURL(`/owner/subscribe?shop=${shop.id}`);
  await expect(autoRenewSwitch(page)).toBeChecked();
});

const MONTHLY = "analytics_monthly";

/** A second shop for the same owner, with no plan yet. */
async function addShopWithoutPlan(ownerId: string): Promise<{ id: string; name: string }> {
  const suffix = randomUUID().slice(0, 8);
  const { data, error } = await admin
    .from("shops")
    .insert({ owner_id: ownerId, slug: `second-${suffix}`, name: `Second Shop ${suffix}` })
    .select("id, name")
    .single();
  if (error) throw error;
  return data;
}

const checkoutsFor = (shopId: string) =>
  stripeCalls((c) => c.path === "checkout/sessions" && c.params["metadata[shop_id]"] === shopId);

test("choosing a plan opens checkout for that plan and the shop that was picked", async ({
  page,
}) => {
  const first = await signInAsOwner(page);
  const second = await addShopWithoutPlan(first.owner.id);
  await page.goto("/owner/subscribe");
  await page.getByRole("combobox").selectOption(second.id);
  await page.getByRole("button", { name: /Start free trial/ }).click();

  const checkout = `/owner/subscribe/checkout?shop=${second.id}&price=${MONTHLY}`;
  await expect(page).toHaveURL(checkout);
  await expect(page.getByRole("heading", { name: "Start your plan" })).toBeVisible();
  await expect(page.getByText(second.name)).toBeVisible();
  await expect(page.getByText("$120 / month", { exact: true })).toBeVisible();
  await expect(page.getByText("Auto-renew is on for this plan")).toBeVisible();
  await expect(page.getByText(/Solo|Team plan|Enterprise/)).toHaveCount(0);
  await termsBox(page).check();
  await expect.poll(() => checkoutsFor(second.id).length).toBeGreaterThan(0);
  expect(checkoutsFor(first.id)).toEqual([]);

  await page.reload();
  await expect(page.getByRole("heading", { name: "Start your plan" })).toBeVisible();
  await page.getByRole("link", { name: "Back to plans" }).click();
  await expect(page).toHaveURL(`/owner/subscribe?shop=${second.id}`);
  await expect(page.getByRole("button", { name: /Start free trial/ })).toHaveCount(1);
});

async function addBarbers(shopId: string, barbers: { name: string; is_active: boolean }[]) {
  const { error } = await admin
    .from("providers")
    .insert(
      barbers.map((b) => ({ shop_id: shopId, display_name: b.name, is_active: b.is_active })),
    );
  if (error) throw error;
}

test("a shop pays for each barber taking bookings", async ({ page }) => {
  const first = await signInAsOwner(page);
  const second = await addShopWithoutPlan(first.owner.id);
  await addBarbers(second.id, [
    { name: "Ana", is_active: true },
    { name: "Ben", is_active: true },
    { name: "Cal", is_active: true },
    { name: "Dee", is_active: false },
  ]);
  // A booth renter is listed on the shop's page but pays for their own shop.
  const renter = await createShopOnTrial();
  const { error } = await admin.from("booth_links").insert({
    host_shop_id: second.id,
    renter_shop_id: renter.id,
    expires_at: new Date(Date.now() + 86_400_000).toISOString(),
    accepted_at: new Date().toISOString(),
  });
  if (error) throw error;

  await page.goto(`/owner/subscribe?shop=${second.id}`);
  await expect(page.getByText("3 barbers taking bookings: $360 / month")).toBeVisible();
  await page.getByRole("button", { name: "Annual" }).click();
  await expect(page.getByText("3 barbers taking bookings: $3,000 / year")).toBeVisible();
  await page.getByRole("button", { name: /Start free trial/ }).click();

  await expect(page.getByText("$3,000 / year", { exact: true })).toBeVisible();
  await expect(page.getByText(/renews automatically every year at \$3,000 \/ year/)).toBeVisible();
  await termsBox(page).check();
  await expect.poll(() => checkoutsFor(second.id).length).toBeGreaterThan(0);
  expect(checkoutsFor(second.id)[0]!.params["line_items[0][quantity]"]).toBe("3");
});

test("a shop with nobody taking bookings pays for one barber", async ({ page }) => {
  const first = await signInAsOwner(page);
  const second = await addShopWithoutPlan(first.owner.id);
  await page.goto(`/owner/subscribe/checkout?shop=${second.id}&price=${MONTHLY}`);
  await expect(page.getByText("$120 / month", { exact: true })).toBeVisible();
  await termsBox(page).check();
  await expect.poll(() => checkoutsFor(second.id).length).toBeGreaterThan(0);
  expect(checkoutsFor(second.id)[0]!.params["line_items[0][quantity]"]).toBe("1");
});

test("checkout stops when the team changed after the owner saw the total", async ({ page }) => {
  const first = await signInAsOwner(page);
  const second = await addShopWithoutPlan(first.owner.id);
  await page.goto(`/owner/subscribe/checkout?shop=${second.id}&price=${MONTHLY}`);
  await expect(page.getByText("$120 / month", { exact: true })).toBeVisible();
  await addBarbers(second.id, [
    { name: "Ana", is_active: true },
    { name: "Ben", is_active: true },
  ]);
  await termsBox(page).check();
  await expect(page.getByRole("alert")).toContainText("2 barbers at $240 / month");
  expect(checkoutsFor(second.id)).toEqual([]);

  await page.reload();
  await expect(page.getByText("$240 / month", { exact: true })).toBeVisible();
  await expect(termsBox(page)).not.toBeChecked();
});

test("checkout says why the plan couldn't be checked", async ({ page }) => {
  const first = await signInAsOwner(page);
  const second = await addShopWithoutPlan(first.owner.id);
  injectFault("plan-status-fails", second.id);
  await page.goto(`/owner/subscribe/checkout?shop=${second.id}&price=${MONTHLY}`);
  const alert = page.getByRole("alert");
  await expect(alert).toContainText("payment hasn't started", { timeout: 20_000 });
  await expect(alert).toContainText("Something went wrong, please try again.");
  expect(checkoutsFor(second.id)).toEqual([]);
});

test("the plan picker on an offline shop's dashboard leads to the same checkout", async ({
  page,
}) => {
  const first = await signInAsOwner(page);
  const { error } = await admin.from("subscriptions").delete().eq("shop_id", first.id);
  if (error) throw error;
  await page.reload();
  await expect(page.getByRole("heading", { name: "Your shop is offline" })).toBeVisible();
  await page.getByRole("button", { name: /Start free trial/ }).click();
  await expect(page).toHaveURL(
    `/owner/subscribe/checkout?shop=${first.id}&price=analytics_monthly`,
  );
});

test("checkout sends the owner back to Billing when there is nothing to pay for", async ({
  page,
}) => {
  const own = await signInAsOwner(page);
  const unpaid = await addShopWithoutPlan(own.owner.id);
  const other = await createShopOnTrial();
  for (const [reason, search] of [
    ["unknown plan", `shop=${unpaid.id}&price=free_forever`],
    ["an old plan", `shop=${unpaid.id}&price=analytics_team_monthly`],
    ["no plan", `shop=${unpaid.id}`],
    ["no shop", `price=${MONTHLY}`],
    ["someone else's shop", `shop=${other.id}&price=${MONTHLY}`],
    ["already on a plan", `shop=${own.id}&price=${MONTHLY}`],
  ]) {
    await page.goto(`/owner/subscribe/checkout?${search}`);
    await expect(page.getByRole("heading", { name: "Billing", exact: true }), reason).toBeVisible();
    expect(new URL(page.url()).pathname, reason).toBe("/owner/subscribe");
  }
  for (const id of [own.id, unpaid.id, other.id]) expect(checkoutsFor(id)).toEqual([]);
});

test("the server refuses checkout for another owner's shop", async ({ page }) => {
  const own = await signInAsOwner(page);
  const stranger = await createShopOnTrial();
  const target = await addShopWithoutPlan(stranger.owner.id);
  const start = (shopId: string) =>
    callServerFn(page, "/src/lib/billing.functions.ts", "createCheckoutSession", {
      shopId,
      priceId: MONTHLY,
      environment: "sandbox",
      returnUrl: "/owner/subscribe",
      agreedTermsVersion: POLICIES_LAST_UPDATED,
      agreedBarbers: 1,
    });

  expect(await start(target.id)).toMatch(/^threw /);
  expect(checkoutsFor(target.id)).toEqual([]);

  // The same call works for the caller's own shop, so the refusal is about ownership.
  const ownUnpaid = await addShopWithoutPlan(own.owner.id);
  expect(await start(ownUnpaid.id)).toMatch(/^returned .*clientSecret/);
});

const afterPayment = (shopId: string) => `/owner/subscribe?shop=${shopId}&billing=complete`;
const startTrial = (shopId: string) =>
  sendSubscriptionEvent({ shopId, subscriptionId: `sub_${shopId}` });

test("Stripe returns the owner to Billing for the shop that was paid for", async ({ page }) => {
  const first = await signInAsOwner(page);
  const second = await addShopWithoutPlan(first.owner.id);
  await page.goto(`/owner/subscribe/checkout?shop=${second.id}&price=${MONTHLY}`);
  await termsBox(page).check();
  await expect.poll(() => checkoutsFor(second.id).length).toBeGreaterThan(0);
  const returnUrl = new URL(checkoutsFor(second.id)[0]!.params["return_url"]!);
  expect(returnUrl.pathname + returnUrl.search).toBe(afterPayment(second.id));
});

test("after payment, the plan shows straight away when Stripe has confirmed it", async ({
  page,
}) => {
  const first = await signInAsOwner(page);
  const second = await addShopWithoutPlan(first.owner.id);
  await startTrial(second.id);
  await page.goto(afterPayment(second.id));
  await expect(autoRenewSwitch(page)).toBeChecked();
  await expect(page.getByText("Setting up your plan…")).toHaveCount(0);
});

test("after payment, the plan appears without a refresh when Stripe is late", async ({ page }) => {
  const first = await signInAsOwner(page);
  const second = await addShopWithoutPlan(first.owner.id);
  await page.goto(afterPayment(second.id));
  await expect(page.getByText("Setting up your plan…")).toBeVisible();
  await expect(page.getByRole("button", { name: /Start free trial|Subscribe now/ })).toHaveCount(0);

  await startTrial(second.id);
  await expect(autoRenewSwitch(page)).toBeChecked();
});

test("after a minute without Stripe, the owner is told not to pay again", async ({ page }) => {
  const first = await signInAsOwner(page);
  const second = await addShopWithoutPlan(first.owner.id);
  await page.clock.install();
  await page.goto(afterPayment(second.id));
  await expect(page.getByText("Setting up your plan…")).toBeVisible();
  await page.clock.fastForward("01:01");

  await expect(page.getByText(/Please don't pay again/)).toBeVisible();
  await expect(page.getByRole("main").getByRole("link", { name: "Contact us" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Start free trial|Subscribe now/ })).toHaveCount(0);

  await startTrial(second.id);
  await page.getByRole("button", { name: "Check again" }).click();
  await expect(autoRenewSwitch(page)).toBeChecked();
});

test("an owner whose plan ended after turning off auto-renew can choose a new one", async ({
  page,
}) => {
  const shop = await signInAsOwner(page);
  const { error } = await admin
    .from("subscriptions")
    .update({ status: "canceled", cancel_at_period_end: true })
    .eq("shop_id", shop.id);
  if (error) throw error;
  await page.goto("/owner/subscribe");
  await expect(page.getByRole("button", { name: /Start free trial/ })).toHaveCount(1);
  await expect(autoRenewSwitch(page)).toHaveCount(0);
});

test("starting again closes the checkout the owner left open", async ({ page }) => {
  const first = await signInAsOwner(page);
  const second = await addShopWithoutPlan(first.owner.id);
  const checkout = `/owner/subscribe/checkout?shop=${second.id}&price=${MONTHLY}`;
  await page.goto(checkout);
  await termsBox(page).check();
  await expect.poll(() => checkoutsFor(second.id).length).toBe(1);

  await page.getByRole("link", { name: "Back to plans" }).click();
  await page.goto(checkout);
  await termsBox(page).check();
  await expect.poll(() => checkoutsFor(second.id).length).toBe(2);

  // The second key names the checkout it replaced, and that one was closed.
  const [firstKey, secondKey] = checkoutsFor(second.id).map((c) => c.idempotencyKey);
  expect(firstKey).toContain(second.id);
  const replaced = secondKey!.match(/cs_test_plan_[\w-]+/)![0];
  expect(stripeCalls((c) => c.path === `checkout/sessions/${replaced}/expire`)).toHaveLength(1);
});

test("an owner who paid and left can't pay again while Stripe is late", async ({ page }) => {
  const first = await signInAsOwner(page);
  const second = await addShopWithoutPlan(first.owner.id);
  injectFault("plan-paid-in-stripe", second.id);
  await page.goto(`/owner/subscribe?shop=${second.id}`);
  await page.getByRole("button", { name: /Start free trial/ }).click();
  await termsBox(page).check();

  await expect(page.getByText("You've already started a plan")).toBeVisible();
  await expect(page.getByRole("button", { name: /Start free trial|Subscribe now/ })).toHaveCount(0);
  expect(checkoutsFor(second.id)).toEqual([]);

  await startTrial(second.id);
  await expect(autoRenewSwitch(page)).toBeChecked();
});

test("if Stripe can't be checked, the owner is told and can't pay", async ({ page }) => {
  const first = await signInAsOwner(page);
  const second = await addShopWithoutPlan(first.owner.id);
  injectFault("plan-lookup-fails", second.id);
  await page.goto(`/owner/subscribe/checkout?shop=${second.id}&price=${MONTHLY}`);
  await termsBox(page).check();
  await expect(page.getByRole("alert")).toContainText("Payment couldn't be started");
  expect(checkoutsFor(second.id)).toEqual([]);
});

test("the card form waits until the owner agrees to the terms", async ({ page }) => {
  const first = await signInAsOwner(page);
  const second = await addShopWithoutPlan(first.owner.id);
  await page.goto(`/owner/subscribe/checkout?shop=${second.id}&price=${MONTHLY}`);
  await expect(termsBox(page)).not.toBeChecked();
  await expect(page.getByText("Tick the box to continue to payment.")).toBeVisible();
  await page.waitForLoadState("networkidle");
  expect(checkoutsFor(second.id)).toEqual([]);

  await termsBox(page).check();
  await expect.poll(() => checkoutsFor(second.id).length).toBeGreaterThan(0);
  const { params } = checkoutsFor(second.id)[0]!;
  expect(params["metadata[terms_version]"]).toBe(POLICIES_LAST_UPDATED);
  expect(params["subscription_data[metadata][terms_version]"]).toBe(POLICIES_LAST_UPDATED);
});

test("the server refuses checkout without agreement to the current terms", async ({ page }) => {
  const first = await signInAsOwner(page);
  const second = await addShopWithoutPlan(first.owner.id);
  const start = (agreement: { agreedTermsVersion?: string }) =>
    callServerFn(page, "/src/lib/billing.functions.ts", "createCheckoutSession", {
      shopId: second.id,
      priceId: MONTHLY,
      environment: "sandbox",
      agreedBarbers: 1,
      ...agreement,
    });

  for (const agreement of [{}, { agreedTermsVersion: "January 1, 2020" }]) {
    expect(await start(agreement)).toMatch(/^returned .*agree to the current Terms of Service/);
  }
  expect(checkoutsFor(second.id)).toEqual([]);
  expect(await start({ agreedTermsVersion: POLICIES_LAST_UPDATED })).toMatch(/clientSecret/);
});

test("auto-renew can be switched off on the Payments tab", async ({ page }) => {
  const shop = await signInAsOwner(page);
  await page.getByRole("tab", { name: "Payments", exact: true }).click();
  const plan = page.getByRole("region", { name: "Your plan" });
  await plan.getByRole("switch", { name: "Auto-renew" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Turn off auto-renew" }).click();

  await expect(plan.getByText(/Ends on .*, no further charges/)).toBeVisible();
  await page.goto(`/owner/subscribe?shop=${shop.id}`);
  await expect(autoRenewSwitch(page)).not.toBeChecked();
});

test("there is no auto-renew switch with lifetime access", async ({ page }) => {
  const shop = await signInAsOwner(page);
  const removed = await admin.from("subscriptions").delete().eq("shop_id", shop.id);
  if (removed.error) throw removed.error;
  const granted = await admin.from("comp_grants").insert({ shop_id: shop.id });
  if (granted.error) throw granted.error;
  await page.goto("/owner");
  await page.getByRole("tab", { name: "Payments", exact: true }).click();
  await expect(page.getByText("Lifetime access")).toBeVisible();
  await expect(autoRenewSwitch(page)).toHaveCount(0);
});

test("the server refuses to change auto-renew for another owner's shop", async ({ page }) => {
  await signInAsOwner(page);
  const stranger = await createShopOnTrial();
  const outcome = await callServerFn(page, "/src/lib/billing.functions.ts", "cancelSubscription", {
    shopId: stranger.id,
    environment: "sandbox",
  });
  expect(outcome).toMatch(/^threw /);
  expect(stripeCalls((c) => c.path === `subscriptions/${stranger.subscriptionId}`)).toEqual([]);
  const { data } = await admin
    .from("subscriptions")
    .select("cancel_at_period_end")
    .eq("shop_id", stranger.id)
    .single();
  expect(data?.cancel_at_period_end).toBe(false);
});
