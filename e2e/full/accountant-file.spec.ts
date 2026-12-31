import type { Page } from "@playwright/test";

import { toShopDate } from "../../src/lib/booking-time";
import type { MonthMoney } from "../../src/lib/month-totals.functions";
import { addMonths, monthOf } from "../../src/lib/months";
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

const FILE = "/src/lib/accountant-file.functions.ts";
const ZONE = "America/Chicago";
const PROFIT_COLUMN = 9;

async function signIn(page: Page, email: string) {
  await page.goto("/account");
  await fillSignIn(page, email);
  await expect(page.getByRole("button", { name: "Delete my account" })).toBeVisible();
}

/** An online payment by a named client, an expense, and a repeating one no page has added yet. */
async function addRecords(shop: TestShop) {
  const now = new Date();
  const month = monthOf(toShopDate(now, ZONE));
  const customer = await createUser("customer");
  await addBooking(shop, customer.id, now, {
    status: "completed",
    payment_status: "paid",
    amount_paid_cents: 4000,
    processing_fee_cents: 146,
    paid_at: now.toISOString(),
  });
  const cost = { shop_id: shop.id, category: "supplies", amount_cents: 1000 };
  const expense = await admin
    .from("expenses")
    .insert({ ...cost, supplier: "Barber Depot", expense_date: `${month}-01` });
  const repeating = await admin.from("repeating_expenses").insert({
    ...cost,
    supplier: "Landlord",
    amount_cents: 500,
    day_of_month: 1,
    start_month: `${addMonths(month, -1)}-01`,
  });
  if (expense.error || repeating.error) throw expense.error ?? repeating.error;
  return month;
}

async function downloadFile(page: Page): Promise<string> {
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download for your accountant" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("accountant-records.csv");
  let csv = "";
  for await (const chunk of await file.createReadStream()) csv += chunk;
  return csv;
}

test("the accountant's file adds up to the month's profit", async ({ page }) => {
  const shop = await createShopOnTrial({ timeZone: ZONE });
  const month = await addRecords(shop);
  await signIn(page, shop.owner.email);
  await page.goto("/owner");
  await page.getByRole("button", { name: "Skip tour" }).click();
  await page.getByRole("tab", { name: "Sales" }).click();
  await page.getByRole("tab", { name: "By month" }).click();
  const csv = await downloadFile(page);

  const rows = csv.trimEnd().split("\r\n").slice(1);
  expect(rows).toHaveLength(5);
  expect(csv).toContain("Barber Depot");
  expect(csv).not.toContain("Casey");
  const profit = rows
    .filter((row) => row.startsWith(month))
    .reduce((total, row) => total + Math.round(Number(row.split(",")[PROFIT_COLUMN]) * 100), 0);
  const outcome = await callServerFn(page, "/src/lib/month-totals.functions.ts", "getMonthTotals", {
    shopId: shop.id,
  });
  const { totals } = JSON.parse(outcome.slice("returned ".length)) as MonthMoney;
  expect(profit).toBe(totals.profitCents);
  expect(profit).toBe(4000 - 146 - 1000 - 500);
});

test("an owner whose shop is offline can download the accountant's file", async ({ page }) => {
  const shop = await createShopOnTrial({ timeZone: ZONE });
  await addRecords(shop);
  const { error } = await admin.from("subscriptions").delete().eq("shop_id", shop.id);
  if (error) throw error;
  await signIn(page, shop.owner.email);
  await page.goto("/owner");
  await expect(page.getByRole("heading", { name: "Your shop is offline" })).toBeVisible();
  await page.getByRole("button", { name: "Skip tour" }).click();
  expect(await downloadFile(page)).toContain("Landlord");
});

test("a link at the top of an offline shop's page jumps to the downloads", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const shop = await createShopOnTrial();
  const { error } = await admin.from("subscriptions").delete().eq("shop_id", shop.id);
  if (error) throw error;
  await signIn(page, shop.owner.email);
  await page.goto("/owner");
  await page.getByRole("button", { name: "Skip tour" }).click();
  // The plan is above the downloads, and pushes them down once it loads.
  await expect(page.getByRole("button", { name: /Start free trial/ })).toHaveCount(1);
  const button = page.getByRole("button", { name: "Download for your accountant" });
  await expect(button).not.toBeInViewport();
  await page.getByRole("link", { name: "Download your records" }).click();
  await expect(button).toBeInViewport();
  await expect(page.getByRole("heading", { name: "Your shop is offline" })).toBeAttached();
});

test("a shop with no records has nothing to download", async ({ page }) => {
  const shop = await createShopOnTrial();
  await signIn(page, shop.owner.email);
  await page.goto("/owner");
  await page.getByRole("button", { name: "Skip tour" }).click();
  await page.getByRole("tab", { name: "Overview" }).click();
  await page.getByRole("button", { name: "Download for your accountant" }).click();
  await expect(page.getByText("There are no records to download yet.")).toBeVisible();
});

test("only the owner can download a shop's records", async ({ page }) => {
  const shop = await createShopOnTrial();
  const other = await createShopOnTrial();
  const provider = await createUser("provider");
  const customer = await createUser("customer");
  const seat = await admin.from("providers").insert({
    shop_id: shop.id,
    user_id: provider.id,
    display_name: "Pat Provider",
    is_active: false,
  });
  if (seat.error) throw seat.error;
  const get = () => callServerFn(page, FILE, "getAccountantFile", { shopId: shop.id });

  await page.goto("/");
  expect(await get(), "signed out").toMatch(/^threw/);
  for (const email of [other.owner.email, provider.email, customer.email]) {
    await signIn(page, email);
    expect(await get(), email).toBe("threw You don't own this shop.");
    await page.context().clearCookies();
    await page.evaluate(() => localStorage.clear());
  }
});

test("a download says when its file is ready, and keeps it long enough for a slow browser", async ({
  page,
}) => {
  const shop = await createShopOnTrial({ timeZone: ZONE });
  await addRecords(shop);
  // Chrome on an iPhone may still need the file after the click.
  await page.addInitScript(() => {
    const removeAddress = URL.revokeObjectURL.bind(URL);
    URL.revokeObjectURL = (address) => {
      document.documentElement.dataset.fileRemoved = "yes";
      removeAddress(address);
    };
  });
  await page.clock.install();
  await signIn(page, shop.owner.email);
  await page.goto("/owner");
  await page.getByRole("button", { name: "Skip tour" }).click();
  await page.getByRole("tab", { name: "Overview" }).click();
  expect(await downloadFile(page)).toContain("Landlord");
  await expect(page.getByText("Your file is ready: accountant-records.csv")).toBeVisible();
  const root = page.locator("html");
  await page.clock.runFor(30_000);
  await expect(root).not.toHaveAttribute("data-file-removed");
  await page.clock.runFor(60_000);
  await expect(root).toHaveAttribute("data-file-removed", "yes");
});

test("the buttons stay where they are while a file is prepared", async ({ page }) => {
  // At this width "Delete shop" would move up beside a narrower button.
  await page.setViewportSize({ width: 1147, height: 800 });
  const shop = await createShopOnTrial();
  await signIn(page, shop.owner.email);
  await page.goto("/owner");
  await page.getByRole("button", { name: "Skip tour" }).click();
  await page.getByRole("tab", { name: "Overview" }).click();
  let letAnswer = () => {};
  const answer = new Promise<void>((resolve) => (letAnswer = resolve));
  await page.route("**/_serverFn/**", async (route) => {
    if (route.request().method() === "POST") await answer;
    await route.fallback();
  });
  const download = page.getByRole("button", { name: "Download for your accountant" });
  const deleteShop = page.getByRole("button", { name: "Delete shop" });
  await download.scrollIntoViewIfNeeded();
  const before = await deleteShop.boundingBox();
  await download.click();
  await expect(page.getByRole("button", { name: "Preparing…" })).toBeDisabled();
  expect(await deleteShop.boundingBox()).toEqual(before);
  letAnswer();
  await expect(page.getByText("There are no records to download yet.")).toBeVisible();
  await expect(download).toBeEnabled();
});
