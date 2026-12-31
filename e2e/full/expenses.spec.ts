import type { Page } from "@playwright/test";

import { addDays, toShopDate } from "../../src/lib/booking-time";
import { addMonths, monthName, monthOf } from "../../src/lib/months";
import { admin, callServerFn, createShopOnTrial, createUser, expect, fillSignIn } from "./helpers";
import { test, type TestShop } from "./helpers";

const EXPENSES = "/src/lib/expenses.functions.ts";
const ZONE = "America/Chicago";
const today = () => toShopDate(new Date(), ZONE);

async function openExpenses(page: Page): Promise<TestShop> {
  const shop = await createShopOnTrial({ timeZone: ZONE });
  await page.goto("/auth?next=/owner");
  await fillSignIn(page, shop.owner.email);
  await page.getByRole("button", { name: "Skip tour" }).click();
  await page.getByRole("tab", { name: "Sales" }).click();
  await page.getByRole("tab", { name: "Expenses" }).click();
  await expect(page.getByRole("heading", { name: "Add an expense" })).toBeVisible();
  return shop;
}

async function savedExpenses(shopId: string) {
  const { data, error } = await admin
    .from("expenses")
    .select("*")
    .eq("shop_id", shopId)
    .order("expense_date");
  if (error) throw error;
  return data;
}

test("an owner adds, changes and deletes an expense", async ({ page }) => {
  const shop = await openExpenses(page);
  await expect(page.getByText("No expenses in this month.")).toBeVisible();

  await page.getByLabel("Amount ($)").fill("42.50");
  await page.getByLabel("Category").selectOption("supplies");
  await page.getByLabel("Paid to (optional)").fill("Barber Depot");
  await page.getByRole("button", { name: "Add expense" }).click();
  const row = page.getByRole("listitem").filter({ hasText: "Barber Depot" });
  await expect(row).toContainText("Supplies");
  await expect(page.getByTestId("expenses-total")).toHaveText("$42.50");
  await expect(page.getByLabel("Amount ($)")).toHaveValue("");
  expect(await savedExpenses(shop.id)).toMatchObject([
    { amount_cents: 4250, category: "supplies", expense_date: today(), note: null },
  ]);

  await row.getByRole("button", { name: "Edit" }).click();
  const dialog = page.getByRole("dialog", { name: "Edit expense" });
  await expect(dialog.getByLabel("Amount ($)")).toHaveValue("42.50");
  await dialog.getByLabel("Amount ($)").fill("1,040");
  await dialog.getByLabel("Note (optional)").fill("Two months of towels");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByTestId("expenses-total")).toHaveText("$1,040.00");
  await expect(row).toContainText("Two months of towels");

  await row.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete expense" }).click();
  await expect(page.getByText("No expenses in this month.")).toBeVisible();
  expect(await savedExpenses(shop.id)).toEqual([]);
});

test("an expense from last month is shown in last month", async ({ page }) => {
  await openExpenses(page);
  const lastMonth = addMonths(monthOf(today()), -1);
  await page.getByLabel("Amount ($)").fill("60");
  await page.getByLabel("Category").selectOption("insurance");
  await page.getByLabel("Date").fill(`${lastMonth}-15`);
  await page.getByRole("button", { name: "Add expense" }).click();

  await expect(page.getByRole("heading", { name: monthName(lastMonth) })).toBeVisible();
  await expect(page.getByTestId("expenses-total")).toHaveText("$60.00");
  await page.getByRole("button", { name: "Next month" }).click();
  await expect(page.getByText("No expenses in this month.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Next month" })).toBeDisabled();
});

test("the form says what is missing or wrong", async ({ page }) => {
  const shop = await openExpenses(page);
  const add = page.getByRole("button", { name: "Add expense" });
  await expect(add).toBeDisabled();
  await page.getByLabel("Amount ($)").fill("12.345");
  await expect(page.getByText("Enter amounts like 12.50")).toBeVisible();
  await page.getByLabel("Amount ($)").fill("12.34");
  await expect(add).toBeDisabled();
  await page.getByLabel("Category").selectOption("other");
  await expect(add).toBeEnabled();
  await page.getByLabel("Date").fill(addDays(today(), 1));
  await expect(page.getByText("That day hasn't happened yet.")).toBeVisible();
  await expect(add).toBeDisabled();
  expect(await savedExpenses(shop.id)).toEqual([]);
});

test("a repeating expense is added each month, changed for later months, and stopped", async ({
  page,
}) => {
  const shop = await openExpenses(page);
  const thisMonth = monthOf(today());
  const start = addMonths(thisMonth, -2);
  await page.getByLabel("Amount ($)").fill("1500");
  await page.getByLabel("Category").selectOption("rent");
  await page.getByLabel("Paid to (optional)").fill("Landlord");
  await page.getByLabel("Date").fill(`${start}-01`);
  await page.getByLabel("Repeats every month").check();
  await page.getByRole("button", { name: "Add expense" }).click();

  // The first is always due today or earlier, so all three months are there.
  await expect.poll(async () => (await savedExpenses(shop.id)).length).toBe(3);
  const repeating = page.getByRole("region", { name: "Repeating expenses" });
  await expect(repeating.getByText(/Landlord/)).toBeVisible();

  await repeating.getByRole("button", { name: "Change" }).click();
  const dialog = page.getByRole("dialog", { name: "Change repeating expense" });
  await dialog.getByLabel("Amount ($)").fill("1600");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(repeating.getByText("$1,600.00")).toBeVisible();
  expect((await savedExpenses(shop.id)).map((e) => e.amount_cents)).toEqual([
    150000, 150000, 150000,
  ]);

  await repeating.getByRole("button", { name: "Stop" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Stop repeating" }).click();
  await expect(repeating).toHaveCount(0);
  expect(await savedExpenses(shop.id)).toHaveLength(3);
});

test("months already due keep the old amount when a repeat is changed or stopped", async ({
  page,
}) => {
  const shop = await openExpenses(page);
  const start = `${addMonths(monthOf(today()), -1)}-01`;
  // Straight into the database: due, but no page has added them yet.
  const repeat = async (supplier: string) => {
    const { data, error } = await admin
      .from("repeating_expenses")
      .insert({
        shop_id: shop.id,
        category: "software_phone",
        supplier,
        amount_cents: 5000,
        day_of_month: 1,
        start_month: start,
      })
      .select("id")
      .single();
    if (error) throw error;
    return { shopId: shop.id, repeatingId: data.id };
  };

  const changed = await callServerFn(page, EXPENSES, "changeRepeatingExpense", {
    ...(await repeat("Phone")),
    amountCents: 9000,
    category: "software_phone",
    supplier: "Phone",
    dayOfMonth: 1,
  });
  expect(changed).toMatch(/^returned/);
  const stopped = await callServerFn(
    page,
    EXPENSES,
    "stopRepeatingExpense",
    await repeat("Booking app"),
  );
  expect(stopped).toMatch(/^returned/);
  expect((await savedExpenses(shop.id)).map((e) => e.amount_cents)).toEqual([
    5000, 5000, 5000, 5000,
  ]);
});

test("two pages opening at once add a repeating expense once, and a deleted one stays gone", async ({
  page,
}) => {
  const shop = await openExpenses(page);
  const month = monthOf(today());
  const { error } = await admin.from("repeating_expenses").insert({
    shop_id: shop.id,
    category: "rent",
    amount_cents: 100000,
    day_of_month: 1,
    start_month: `${month}-01`,
  });
  if (error) throw error;
  const open = () => callServerFn(page, EXPENSES, "getExpenses", { shopId: shop.id });
  await Promise.all([open(), open(), open()]);
  const [added, ...extra] = await savedExpenses(shop.id);
  expect(extra).toEqual([]);

  await callServerFn(page, EXPENSES, "deleteExpense", { shopId: shop.id, expenseId: added!.id });
  await open();
  expect(await savedExpenses(shop.id)).toEqual([]);
});

test("only the shop's owner can see or change its expenses", async ({ page }) => {
  const shop = await createShopOnTrial({ timeZone: ZONE });
  const expense = { shop_id: shop.id, category: "other", amount_cents: 1000 };
  const saved = await admin
    .from("expenses")
    .insert({ ...expense, expense_date: today() })
    .select("id")
    .single();
  const repeating = await admin
    .from("repeating_expenses")
    .insert({ ...expense, day_of_month: 1, start_month: `${addMonths(monthOf(today()), 1)}-01` })
    .select("id")
    .single();
  if (saved.error || repeating.error) throw saved.error ?? repeating.error;
  const expenseId = saved.data.id;
  const repeatingId = repeating.data.id;
  const details = { amountCents: 1, category: "rent", supplier: "" };
  const calls = (shopId: string): [string, object][] => [
    ["getExpenses", { shopId }],
    ["addExpense", { shopId, ...details, date: today(), note: "" }],
    ["changeExpense", { shopId, expenseId, ...details, date: today(), note: "" }],
    ["deleteExpense", { shopId, expenseId }],
    ["addRepeatingExpense", { shopId, ...details, startDate: today() }],
    ["changeRepeatingExpense", { shopId, repeatingId, ...details, dayOfMonth: 2 }],
    ["stopRepeatingExpense", { shopId, repeatingId }],
  ];

  await page.goto("/");
  for (const [name, data] of calls(shop.id)) {
    expect(await callServerFn(page, EXPENSES, name, data), `signed out: ${name}`).toMatch(/^threw/);
  }

  const customer = await createUser("customer");
  await page.goto("/account");
  await fillSignIn(page, customer.email);
  await expect(page.getByRole("button", { name: "Delete my account" })).toBeVisible();
  for (const [name, data] of calls(shop.id)) {
    const outcome = await callServerFn(page, EXPENSES, name, data);
    expect(outcome, `customer: ${name}`).toBe("threw You don't own this shop.");
  }

  // Another owner naming their own shop can't reach this shop's records by their id.
  await page.context().clearCookies();
  await page.evaluate(() => localStorage.clear());
  const other = await openExpenses(page);
  for (const [name, data] of calls(shop.id)) {
    const outcome = await callServerFn(page, EXPENSES, name, data);
    expect(outcome, `other owner: ${name}`).toBe("threw You don't own this shop.");
  }
  for (const [name, data] of calls(other.id).filter(([name]) =>
    /^(change|delete|stop)/.test(name),
  )) {
    const outcome = await callServerFn(page, EXPENSES, name, data);
    expect(outcome, `own shop, other's record: ${name}`).toMatch(/^threw .*no longer there/);
  }
  expect(await savedExpenses(shop.id)).toMatchObject([{ id: expenseId, amount_cents: 1000 }]);
  const left = await admin.from("repeating_expenses").select("amount_cents").eq("id", repeatingId);
  expect(left.data).toEqual([{ amount_cents: 1000 }]);
});
