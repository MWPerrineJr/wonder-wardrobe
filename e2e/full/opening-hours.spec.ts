import type { Page } from "@playwright/test";

import { addDays, DEFAULT_TIME_ZONE, toShopDate } from "../../src/lib/booking-time";
import { admin, createShopOnTrial, createUser, expect, fillSignIn, test } from "./helpers";
import type { TestShop } from "./helpers";

const date = addDays(toShopDate(new Date(), DEFAULT_TIME_ZONE), 3);

/** Fills in the booking form for 10:00 AM and stops before the last click. */
async function fillBooking(page: Page, shop: TestShop) {
  const customer = await createUser("customer");
  await page.goto(`/auth?next=/shop/${shop.slug}`);
  await fillSignIn(page, customer.email);
  await expect(page).toHaveURL(`/shop/${shop.slug}`);
  await page.locator('input[type="date"]').fill(date);
  await page.getByRole("button", { name: "10:00 AM", exact: true }).click();
  await page.getByPlaceholder("John Doe").fill("Casey Customer");
  await page.getByPlaceholder("(555) 000-0000").fill("(555) 010-0000");
}

async function bookingCount(shop: TestShop) {
  const { count, error } = await admin
    .from("bookings")
    .select("id", { count: "exact", head: true })
    .eq("shop_id", shop.id);
  if (error) throw error;
  return count;
}

test("a request altered to book 3 AM is refused", async ({ page }) => {
  const shop = await createShopOnTrial();
  await fillBooking(page, shop);

  let altered = false;
  await page.route("**/_serverFn/**", (route) => {
    const body = route.request().postData() ?? "";
    if (!body.includes('"10:00"')) return route.fallback();
    altered = true;
    return route.fallback({ postData: body.replace('"10:00"', '"03:00"') });
  });
  await page.getByRole("button", { name: /Confirm booking/ }).click();

  await expect(page.getByText("That time isn't available. Please pick another.")).toBeVisible();
  expect(altered).toBe(true);
  expect(await bookingCount(shop)).toBe(0);
});

test("a day the shop closes while the customer is booking can't be booked", async ({ page }) => {
  const shop = await createShopOnTrial();
  await fillBooking(page, shop);

  const { error } = await admin.from("shop_hours").insert({
    shop_id: shop.id,
    weekday: new Date(`${date}T00:00:00Z`).getUTCDay(),
    open_time: "09:00",
    close_time: "18:00",
    is_closed: true,
  });
  if (error) throw error;
  await page.getByRole("button", { name: /Confirm booking/ }).click();

  await expect(page.getByText("That time isn't available. Please pick another.")).toBeVisible();
  await expect(page.getByText("The shop is closed on this day.")).toBeVisible();
  expect(await bookingCount(shop)).toBe(0);
});
