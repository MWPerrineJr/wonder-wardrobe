import { randomUUID } from "node:crypto";

import type { Page } from "@playwright/test";

import { addDays, toInstant, toShopDate } from "../../src/lib/booking-time";
import { addMonths, lastDayOf, monthName, monthOf } from "../../src/lib/months";
import type { DaySales } from "../../src/lib/daily-totals.functions";
import type { MonthMoney } from "../../src/lib/month-totals.functions";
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

const MONTH = "/src/lib/month-totals.functions.ts";
const DAY = "/src/lib/daily-totals.functions.ts";
const ZONE = "America/Chicago";

const thisMonth = () => monthOf(toShopDate(new Date(), ZONE));
/** A moment on the shop's clock. Late evenings there are already the next day in UTC. */
const at = (date: string, time: string) => toInstant(date, time, ZONE);

async function openByMonth(page: Page, shop: TestShop) {
  await page.goto("/auth?next=/owner");
  await fillSignIn(page, shop.owner.email);
  await page.getByRole("button", { name: "Skip tour" }).click();
  await page.getByRole("tab", { name: "Sales" }).click();
  await page.getByRole("tab", { name: "By month" }).click();
  await expect(page.getByRole("heading", { name: monthName(thisMonth()) })).toBeVisible();
}

async function call<T>(page: Page, path: string, name: string, data: unknown): Promise<T> {
  const outcome = await callServerFn(page, path, name, data);
  expect(outcome).toMatch(/^returned/);
  return JSON.parse(outcome.slice("returned ".length)) as T;
}

/** Checks a $40.00 appointment out in cash, on the shop's today, as the app does. */
async function checkOut(page: Page, shop: TestShop, bookingId: string, money: Money = {}) {
  const { depositCents = 0, taxCents = 0, tipCents = 0 } = money;
  const dueCents = 4000 + taxCents + tipCents - depositCents;
  await call(page, "/src/lib/checkout.functions.ts", "completeSale", {
    shopId: shop.id,
    bookingId,
    requestId: randomUUID(),
    lines: [{ type: "booked", providerId: null }],
    discountCents: 0,
    tipCents,
    tipProviderId: null,
    payments: [{ method: "cash", amountCents: dueCents }],
    expectedDueCents: dueCents,
  });
  const sale = await admin.from("sales").select("id").eq("booking_id", bookingId).single();
  if (sale.error) throw sale.error;
  return { shopId: shop.id, saleId: sale.data.id, requestId: randomUUID() };
}
type Money = { depositCents?: number; taxCents?: number; tipCents?: number };

test("a month shows what the shop made, and equals the sum of its days", async ({ page }) => {
  const shop = await createShopOnTrial({ timeZone: ZONE });
  const settings = await admin
    .from("shops")
    .update({ tax_rate_thousandths: 8250, tax_services: true })
    .eq("id", shop.id);
  if (settings.error) throw settings.error;
  const month = thisMonth();
  const lastMonth = addMonths(month, -1);
  const customer = await createUser("customer");
  const deposited = await addBooking(shop, customer.id, at(`${month}-01`, "10:00"), {
    status: "confirmed",
    payment_status: "paid",
    amount_paid_cents: 1250,
    processing_fee_cents: 67,
    paid_at: at(`${month}-01`, "00:30").toISOString(),
  });
  // Paid in the last hour of last month, already this month in UTC, and half refunded since.
  await addBooking(shop, customer.id, at(`${month}-01`, "12:00"), {
    status: "cancelled",
    payment_status: "refunded",
    amount_paid_cents: 4000,
    refunded_cents: 2000,
    processing_fee_cents: 146,
    paid_at: at(lastDayOf(lastMonth), "23:30").toISOString(),
    refunded_at: at(`${month}-01`, "00:30").toISOString(),
  });
  const cost = { shop_id: shop.id, category: "rent" };
  const expenses = await admin.from("expenses").insert([
    { ...cost, amount_cents: 100, expense_date: `${month}-01` },
    { ...cost, amount_cents: 5000, expense_date: lastDayOf(lastMonth) },
  ]);
  // Due in both months, but no page has added it yet.
  const repeating = await admin
    .from("repeating_expenses")
    .insert({ ...cost, amount_cents: 500, day_of_month: 1, start_month: `${lastMonth}-01` });
  if (expenses.error || repeating.error) throw expenses.error ?? repeating.error;

  await openByMonth(page, shop);
  const money = { depositCents: 1250, taxCents: 330, tipCents: 1000 };
  const sale = await checkOut(page, shop, deposited.id, money);
  await call(page, DAY, "refundSale", { ...sale, itemIds: [], tipCents: 400, method: "cash" });
  // Coming back to the tab shows the sale made since.
  await page.getByRole("tab", { name: "By day" }).click();
  await page.getByRole("tab", { name: "By month" }).click();

  const rows = page.getByTestId("month-totals").locator("dl > div");
  await expect(rows).toHaveText([
    "Money received$29.30",
    "Sales tax collected-$3.30",
    "Tips-$6.00",
    "Processing fees-$0.67",
    "Expenses-$6.00",
    "Profit$13.33",
    "Profit plus tips$19.33",
  ]);
  await expect(page.getByText(/not tax advice/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Next month" })).toBeDisabled();

  const { totals } = await call<MonthMoney>(page, MONTH, "getMonthTotals", { shopId: shop.id });
  const summed = { receivedCents: 0, taxCents: 0, tipsCents: 0, processingFeesCents: 0 };
  const today = toShopDate(new Date(), ZONE);
  for (let date = `${month}-01`; date <= today; date = addDays(date, 1)) {
    const day = await call<DaySales>(page, DAY, "getDaySales", { shopId: shop.id, date });
    summed.receivedCents += day.totals.receivedCents;
    summed.taxCents += day.totals.taxCents;
    summed.tipsCents += day.totals.tipsCents;
    summed.processingFeesCents += day.totals.processingFeesCents;
  }
  expect(totals).toMatchObject(summed);

  await page.getByRole("button", { name: "Previous month" }).click();
  await expect(page.getByRole("heading", { name: monthName(lastMonth) })).toBeVisible();
  await expect(rows).toHaveText([
    "Money received$40.00",
    "Sales tax collected$0.00",
    "Tips$0.00",
    "Processing fees-$1.46",
    "Expenses-$55.00",
    "Profit-$16.46",
    "Profit plus tips-$16.46",
  ]);
});

test("a month says how many completed appointments were never checked out", async ({ page }) => {
  const shop = await createShopOnTrial({ timeZone: ZONE });
  const firstDay = `${thisMonth()}-01`;
  const customer = await createUser("customer");
  const add = (startsAt: Date, details: Parameters<typeof addBooking>[3] = {}) =>
    addBooking(shop, customer.id, startsAt, { status: "completed", ...details });

  await add(at(addDays(firstDay, -1), "23:30"));
  await add(at(firstDay, "08:00"));
  const voided = await add(at(firstDay, "09:00"));
  // None of these is missing money: checked out, paid in full online, not completed.
  const checkedOut = await add(at(firstDay, "10:00"));
  await add(at(firstDay, "11:00"), {
    payment_status: "paid",
    amount_paid_cents: 4000,
    paid_at: at(firstDay, "07:00").toISOString(),
  });
  await add(at(firstDay, "12:00"), { status: "no_show" });

  await openByMonth(page, shop);
  await checkOut(page, shop, checkedOut.id);
  await call(page, DAY, "voidSale", await checkOut(page, shop, voided.id));
  // Voiding opens the appointment again; the owner then only marks it completed.
  const marked = await admin.from("bookings").update({ status: "completed" }).eq("id", voided.id);
  if (marked.error) throw marked.error;
  await page.getByRole("tab", { name: "By day" }).click();
  await page.getByRole("tab", { name: "By month" }).click();
  await expect(page.getByText(/^2 completed appointments were never checked out/)).toBeVisible();
  await page.getByRole("button", { name: "Previous month" }).click();
  await expect(page.getByText(/^1 completed appointment was never checked out/)).toBeVisible();
  await page.getByRole("button", { name: "Previous month" }).click();
  await expect(page.getByText(/never checked out/)).toHaveCount(0);
});

test("only the owner of a live shop can see its month", async ({ page }) => {
  const shop = await createShopOnTrial({ timeZone: ZONE });
  const other = await createShopOnTrial({ timeZone: ZONE });
  const customer = await createUser("customer");
  const provider = await createUser("provider");
  const seat = await admin.from("providers").insert({
    shop_id: shop.id,
    user_id: provider.id,
    display_name: "Pat Provider",
    is_active: false,
  });
  if (seat.error) throw seat.error;
  const open = () => callServerFn(page, MONTH, "getMonthTotals", { shopId: shop.id });

  await page.goto("/");
  expect(await open(), "signed out").toMatch(/^threw/);
  for (const { email } of [customer, provider, other.owner, shop.owner]) {
    await page.goto("/account");
    await fillSignIn(page, email);
    await expect(page.getByRole("button", { name: "Delete my account" })).toBeVisible();
    if (email === shop.owner.email) break;
    expect(await open(), email).toBe("threw You don't own this shop.");
    await page.context().clearCookies();
    await page.evaluate(() => localStorage.clear());
  }
  expect(await open()).toMatch(/^returned/);
  const { error } = await admin.from("subscriptions").delete().eq("shop_id", shop.id);
  if (error) throw error;
  expect(await open()).toMatch(/^threw Your shop is offline/);
});
