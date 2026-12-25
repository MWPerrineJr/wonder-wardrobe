import { randomUUID } from "node:crypto";

import type { Page } from "@playwright/test";

import { addDays, toShopDate } from "../../src/lib/booking-time";
import {
  addBooking,
  admin,
  callServerFn,
  createShopOnTrial,
  createUser,
  expect,
  fillSignIn,
  test,
  type TestShop,
} from "./helpers";

const TOTALS = "/src/lib/daily-totals.functions.ts";

async function openSales(page: Page, shop: TestShop) {
  await page.goto("/auth?next=/owner");
  await fillSignIn(page, shop.owner.email);
  await page.getByRole("button", { name: "Skip tour" }).click();
  await page.getByRole("tab", { name: "Sales" }).click();
}

/** Sells a $18.00 product and a $40.00 cut in cash, with a $10.00 tip, through the server. */
async function sellForCash(page: Page, shop: TestShop) {
  const { data: service } = await admin
    .from("services")
    .select("id")
    .eq("shop_id", shop.id)
    .single();
  const { data: provider } = await admin
    .from("providers")
    .select("id")
    .eq("shop_id", shop.id)
    .single();
  const outcome = await callServerFn(page, "/src/lib/checkout.functions.ts", "completeSale", {
    shopId: shop.id,
    bookingId: null,
    requestId: randomUUID(),
    lines: [
      { type: "service", serviceId: service!.id, quantity: 1, providerId: provider!.id },
      { type: "product", name: "Beard oil", unitPriceCents: 1800, quantity: 1, providerId: null },
    ],
    discountCents: 0,
    tipCents: 1000,
    tipProviderId: provider!.id,
    payments: [{ method: "cash", amountCents: 6800 }],
    expectedDueCents: 6800,
  });
  expect(outcome).toMatch(/^returned/);
}

test("the day adds up sales, refunds and online money, and the owner closes it", async ({
  page,
}) => {
  const shop = await createShopOnTrial();
  const customer = await createUser("customer");
  const online = {
    payment_status: "paid",
    payment_environment: "sandbox",
    processing_fee_cents: 146,
    amount_paid_cents: 4000,
  };
  // Paid today for next week, and paid three days ago for today: only the first is today's money.
  await addBooking(shop, customer.id, new Date(Date.now() + 7 * 86_400_000), {
    ...online,
    status: "confirmed",
    paid_at: new Date().toISOString(),
  });
  await addBooking(shop, customer.id, new Date(), {
    ...online,
    status: "confirmed",
    paid_at: new Date(Date.now() - 3 * 86_400_000).toISOString(),
  });
  await openSales(page, shop);
  await sellForCash(page, shop);
  await page.reload();
  await page.getByRole("tab", { name: "Sales" }).click();

  await expect(page.getByTestId("received")).toHaveText("$108.00");
  await expect(page.getByTestId("expected-cash")).toHaveText("$68.00");
  await expect(page.getByRole("row", { name: "Test Provider $40.00 $0.00 $10.00" })).toBeVisible();
  await expect(page.getByRole("row", { name: "Shop $0.00 $18.00 $0.00" })).toBeVisible();

  await test.step("refund the product and part of the tip", async () => {
    await page.getByRole("button", { name: "Refund", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Refund" });
    await dialog.getByLabel(/Beard oil/).check();
    await dialog.getByLabel(/Tip to refund/).fill("11");
    await expect(dialog.getByText("The tip left to refund is $10.00.")).toBeVisible();
    await dialog.getByLabel(/Tip to refund/).fill("2");
    await dialog.getByRole("button", { name: "Refund $20.00" }).click();
    await expect(page.getByText("Refund saved.")).toBeVisible();
    await expect(page.getByTestId("expected-cash")).toHaveText("$48.00");
    await expect(page.getByTestId("received")).toHaveText("$88.00");
  });

  await test.step("close the day, then sell once more", async () => {
    await page.getByLabel("Cash counted ($)").fill("47.50");
    await page.getByRole("button", { name: "Close the day" }).click();
    await expect(
      page.getByText(/counted \$47\.50, expected \$48\.00, \$0\.50 short/),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Void", exact: true })).toHaveCount(0);
    await sellForCash(page, shop);
    await page.reload();
    await page.getByRole("tab", { name: "Sales" }).click();
    await expect(page.getByText(/Added after closing/)).toHaveCount(1);
    await expect(page.getByTestId("expected-cash")).toHaveText("$116.00");
    await page.getByLabel("Cash counted ($)").fill("116");
    await page.getByRole("button", { name: "Close again" }).click();
    await expect(page.getByText(/no difference/)).toBeVisible();
    await expect(page.getByText(/Earlier count/)).toBeVisible();
  });
});

test("the day is the shop's own, wherever the owner is", async ({ page }) => {
  // Always a different date from Los Angeles, whose clock is 21 to 22 hours behind.
  const zone = "Pacific/Kiritimati";
  const shop = await createShopOnTrial({ timeZone: zone });
  await openSales(page, shop);
  await sellForCash(page, shop);
  await page.reload();
  await page.getByRole("tab", { name: "Sales" }).click();

  const today = toShopDate(new Date(), zone);
  await expect(page.getByLabel("Day", { exact: true })).toHaveValue(today);
  await expect(page.getByTestId("received")).toHaveText("$68.00");
  await page.getByRole("button", { name: "Previous day" }).click();
  await expect(page.getByLabel("Day", { exact: true })).toHaveValue(addDays(today, -1));
  await expect(page.getByTestId("received")).toHaveText("$0.00");

  const tomorrow = { shopId: shop.id, date: addDays(today, 1), countedCashCents: 0, note: "" };
  expect(await callServerFn(page, TOTALS, "closeDay", tomorrow)).toBe(
    "threw That day hasn't happened yet.",
  );
});

test("analytics counts money taken at checkout", async ({ page }) => {
  const shop = await createShopOnTrial();
  await openSales(page, shop);
  await sellForCash(page, shop);
  await page.goto("/owner/analytics");
  await expect(page.getByText("Online and at checkout", { exact: true })).toBeVisible();
  await expect(page.getByText("$68", { exact: false }).first()).toBeVisible();
});
