import { randomUUID } from "node:crypto";

import type { Page } from "@playwright/test";

import {
  admin,
  callServerFn,
  createShopOnTrial,
  createUser,
  expect,
  fillSignIn,
  test,
  type TestShop,
} from "./helpers";

const LINKS = "/src/lib/payment-links.functions.ts";
const CHECKOUT = "/src/lib/checkout.functions.ts";
const TOTALS = "/src/lib/daily-totals.functions.ts";
const NO_LINKS = { cash_app: "", venmo: "", paypal: "", square: "" };

async function signIn(page: Page, email: string) {
  await page.goto("/account");
  await fillSignIn(page, email);
  await expect(page.getByRole("button", { name: "Delete my account" })).toBeVisible();
}

async function openOwner(page: Page, shop: TestShop, tab: string) {
  await signIn(page, shop.owner.email);
  await page.goto("/owner");
  await page.getByRole("button", { name: "Skip tour" }).click();
  await page.getByRole("tab", { name: tab, exact: true }).click();
}

async function savedLinks(shop: TestShop) {
  const { data, error } = await admin
    .from("shop_payment_links")
    .select("cash_app_url, venmo_url, paypal_url, square_url")
    .eq("shop_id", shop.id)
    .maybeSingle();
  if (error) throw error;
  return data;
}

async function salesOf(shop: TestShop) {
  const { data, error } = await admin
    .from("sales")
    .select("id, due_cents, payments:sale_payments(method, amount_cents)")
    .eq("shop_id", shop.id);
  if (error) throw error;
  return data;
}

async function saveLinks(shop: TestShop, links: Record<string, string>) {
  const { error } = await admin.from("shop_payment_links").upsert({ shop_id: shop.id, ...links });
  if (error) throw error;
}

/** Opens a new sale with a $45.00 product on it. */
async function startSale(page: Page) {
  await page.getByRole("button", { name: "New sale" }).click();
  const dialog = page.getByRole("dialog", { name: "New sale" });
  await dialog.getByLabel("Product name").fill("Beard kit");
  await dialog.getByLabel("Product price").fill("45");
  await dialog.getByRole("button", { name: "Add product" }).click();
  return dialog;
}

test("an owner saves their links, and a wrong one is refused where it was typed", async ({
  page,
}) => {
  const shop = await createShopOnTrial();
  await openOwner(page, shop, "Payments");
  const card = page.getByRole("region", { name: "Your payment links" });
  await card.getByLabel("Cash App").fill("https://evil.example/$thecut");
  await expect(card.getByText(/That link isn't a Cash App address/)).toBeVisible();
  await expect(card.getByRole("button", { name: "Save payment links" })).toBeDisabled();

  await card.getByLabel("Cash App").fill("$thecut");
  await card.getByLabel("Venmo").fill("@The-Cut");
  await card.getByRole("button", { name: "Save payment links" }).click();
  await expect(page.getByText("Payment links saved.")).toBeVisible();
  expect(await savedLinks(shop)).toEqual({
    cash_app_url: "https://cash.app/$thecut",
    venmo_url: "https://venmo.com/The-Cut",
    paypal_url: null,
    square_url: null,
  });

  // They're still there next time, and emptying a box removes one.
  await page.reload();
  await page.getByRole("tab", { name: "Payments", exact: true }).click();
  await expect(card.getByLabel("Cash App")).toHaveValue("https://cash.app/$thecut");
  await card.getByLabel("Venmo").fill("");
  await card.getByRole("button", { name: "Save payment links" }).click();
  await expect.poll(async () => (await savedLinks(shop))?.venmo_url).toBeNull();
});

test("a client pays the shop's own Cash App, and nothing is saved until the owner got it", async ({
  page,
}) => {
  const shop = await createShopOnTrial();
  await saveLinks(shop, { cash_app_url: "https://cash.app/$thecut" });
  await openOwner(page, shop, "Sales");
  const dialog = await startSale(page);
  await expect(dialog.getByRole("button", { name: "Venmo" })).toHaveCount(0);
  await dialog.getByRole("button", { name: "Cash App" }).click();

  await expect(dialog.getByRole("img", { name: "Cash App code for $45.00" })).toBeVisible();
  const link = dialog.getByRole("link", { name: "$thecut" });
  // Cash App ignores an amount in the link, so the client is told to type it.
  await expect(link).toHaveAttribute("href", "https://cash.app/$thecut");
  await expect(dialog.getByText("Your client types $45.00 after scanning.")).toBeVisible();
  await dialog.getByLabel("Tip ($)").fill("5");
  await expect(dialog.getByText("Your client types $50.00 after scanning.")).toBeVisible();
  await expect(dialog.getByText(/We can't see this payment/)).toBeVisible();
  expect(await salesOf(shop)).toEqual([]);

  await dialog.getByRole("button", { name: "I got it: $50.00" }).click();
  await expect(page.getByText("Sale saved.")).toBeVisible();
  expect((await salesOf(shop)).map((sale) => sale.payments)).toEqual([
    [{ method: "cash_app", amount_cents: 5000 }],
  ]);
  const received = page.locator("section", { has: page.getByTestId("received") });
  await expect(received.getByText("Cash App")).toBeVisible();
  await expect(received.getByText("Venmo")).toHaveCount(0);

  // A refund can go back the same way, and the screen says the owner sends it.
  await page.getByRole("button", { name: "Refund" }).click();
  const refund = page.getByRole("dialog", { name: "Refund" });
  await expect(refund.getByText(/send it back in your payment app/)).toBeVisible();
  await refund.getByRole("checkbox", { name: /Beard kit/ }).check();
  await refund.getByLabel("Given back with").selectOption("Cash App");
  await refund.getByRole("button", { name: "Refund $45.00" }).click();
  await expect(page.getByText("Refund saved.")).toBeVisible();
});

test("checkout says where to add payment links until the shop has one", async ({ page }) => {
  const shop = await createShopOnTrial();
  await openOwner(page, shop, "Sales");
  const hint = page.getByText(/save your links on the dashboard's Payments tab/);
  const dialog = await startSale(page);
  await expect(hint).toBeVisible();
  await dialog.getByRole("button", { name: "Close" }).click();
  await saveLinks(shop, { venmo_url: "https://venmo.com/The-Cut" });
  await startSale(page);
  await expect(page.getByRole("button", { name: "Venmo" })).toBeVisible();
  await expect(hint).toHaveCount(0);
});

test("a split sale shows a code for the part paid in an app", async ({ page }) => {
  const shop = await createShopOnTrial();
  await saveLinks(shop, { square_url: "https://square.link/u/AbC123" });
  await openOwner(page, shop, "Sales");
  const dialog = await startSale(page);
  await dialog.getByRole("button", { name: "Split" }).click();
  await dialog.getByLabel("Cash ($)").fill("20");
  await dialog.getByLabel("Square ($)").fill("25");
  await expect(dialog.getByRole("img", { name: "Square code for $25.00" })).toBeVisible();
  await expect(dialog.getByText("Your client types $25.00 after scanning.")).toBeVisible();
  await dialog.getByRole("button", { name: "Finish sale: $45.00" }).click();
  await expect(page.getByText("Sale saved.")).toBeVisible();
  const [sale] = await salesOf(shop);
  expect(sale!.payments).toContainEqual({ method: "square", amount_cents: 2500 });
});

test("only a shop's owner can see or change its links, and only good ones are saved", async ({
  page,
}) => {
  const shop = await createShopOnTrial();
  await saveLinks(shop, { cash_app_url: "https://cash.app/$thecut" });
  const other = await createShopOnTrial();
  const save = (links: Record<string, string>) =>
    callServerFn(page, LINKS, "savePaymentLinks", {
      shopId: shop.id,
      links: { ...NO_LINKS, ...links },
    });

  for (const email of [other.owner.email, (await createUser("customer")).email]) {
    await page.context().clearCookies();
    await page.goto("/");
    await page.evaluate(() => localStorage.clear());
    await signIn(page, email);
    expect(await save({ cash_app: "$thief" })).toContain("You don't own this shop");
    expect(await callServerFn(page, LINKS, "getPaymentLinks", { shopId: shop.id })).toContain(
      "You don't own this shop",
    );
  }
  await page.evaluate(() => localStorage.clear());
  await signIn(page, shop.owner.email);
  expect(await save({ cash_app: "https://evil.example/$thecut" })).toContain(
    "isn't a Cash App address",
  );
  expect((await savedLinks(shop))?.cash_app_url).toBe("https://cash.app/$thecut");
});

test("a sale or refund can't be typed in as paid by phone", async ({ page }) => {
  const shop = await createShopOnTrial();
  await signIn(page, shop.owner.email);
  const sold = await callServerFn(page, CHECKOUT, "completeSale", {
    shopId: shop.id,
    bookingId: null,
    requestId: randomUUID(),
    lines: [{ type: "product", name: "Comb", unitPriceCents: 500, quantity: 1, providerId: null }],
    discountCents: 0,
    tipCents: 0,
    tipProviderId: null,
    payments: [{ method: "phone", amountCents: 500 }],
    expectedDueCents: 500,
  });
  expect(sold).toContain("threw");
  expect(await salesOf(shop)).toEqual([]);
  expect(
    await callServerFn(page, TOTALS, "refundSale", {
      shopId: shop.id,
      saleId: randomUUID(),
      requestId: randomUUID(),
      itemIds: [],
      tipCents: 100,
      method: "phone",
    }),
  ).toContain("invalid_value");
});
