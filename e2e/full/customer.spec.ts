import type { Page } from "@playwright/test";

import { admin, createShopOnTrial, createUser, expect, fillSignIn, fillSignUp } from "./helpers";
import { loginExists, sendBookingPaidEvent, stripeCalls, test, uniqueEmail } from "./helpers";

const CUSTOMER_NAME = "Casey Customer";
const DAYS_AHEAD = 3; // Beyond the 24-hour window, so cancelling is free.

function bookingDate(): string {
  const date = new Date();
  date.setDate(date.getDate() + DAYS_AHEAD);
  return date.toLocaleDateString("en-CA"); // YYYY-MM-DD in local time
}

async function chooseTimeAndSubmit(page: Page, submitLabel: RegExp) {
  await page.locator('input[type="date"]').fill(bookingDate());
  await page.getByRole("button", { name: "10:00 AM" }).click();
  await page.getByPlaceholder("John Doe").fill(CUSTOMER_NAME);
  await page.getByPlaceholder("(555) 000-0000").fill("(555) 010-0000");
  await page.getByRole("button", { name: submitLabel }).click();
}

async function cancelOnlyBooking(page: Page) {
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  const dialog = page.getByRole("alertdialog");
  await dialog.getByRole("button").last().click();
  await expect(page.getByText(/Appointment cancelled/)).toBeVisible();
}

async function onlyBooking(shopId: string) {
  const { data, error } = await admin.from("bookings").select("*").eq("shop_id", shopId).single();
  if (error) throw error;
  return data;
}

test("a customer books, cancels and deletes their account; the shop keeps a nameless record", async ({
  page,
}) => {
  const shop = await createShopOnTrial();

  await test.step("sign up from the shop page and come back to it", async () => {
    await page.goto(`/shop/${shop.slug}`);
    await page.getByRole("link", { name: "Sign in to book" }).click();
    await fillSignUp(page, uniqueEmail("customer"), CUSTOMER_NAME);
    await expect(page).toHaveURL(`/shop/${shop.slug}`);
  });

  await test.step("book", async () => {
    await chooseTimeAndSubmit(page, /Confirm booking/);
    await expect(page.getByRole("heading", { name: "Booking confirmed" })).toBeVisible();
  });
  const booking = await onlyBooking(shop.id);
  expect(booking.customer_name).toBe(CUSTOMER_NAME);
  const customerId = booking.customer_id!;

  const dialog = page.getByRole("alertdialog");
  await test.step("deletion is refused while the appointment is upcoming", async () => {
    await page.goto("/account");
    await page.getByRole("button", { name: "Delete my account" }).click();
    await expect(dialog.getByText(/You have 1 upcoming appointment/)).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Delete my account" })).toBeDisabled();
    await dialog.getByRole("button", { name: "Keep my account" }).click();
  });

  await test.step("cancel, then delete", async () => {
    await cancelOnlyBooking(page);
    await page.getByRole("button", { name: "Delete my account" }).click();
    await dialog.getByLabel("Type DELETE to confirm").fill("DELETE");
    await dialog.getByRole("button", { name: "Delete my account" }).click();
    await expect(page.getByText("Your account has been deleted.")).toBeVisible();
  });

  expect(await loginExists(customerId)).toBe(false);
  expect(await onlyBooking(shop.id)).toMatchObject({
    id: booking.id,
    status: "cancelled",
    customer_id: null,
    customer_name: null,
    customer_phone: null,
  });
});

test("a date picked while the page is still loading is the date that gets booked", async ({
  page,
}) => {
  const shop = await createShopOnTrial();
  const customer = await createUser("customer");
  await page.goto("/auth?next=/account");
  await fillSignIn(page, customer.email);
  await expect(page.getByRole("heading", { name: "My account", exact: true })).toBeVisible();

  // Hold the page's scripts back for a moment, like a slow connection does.
  const scriptsMayLoad = new Promise((resolve) => setTimeout(resolve, 2_000));
  await page.route("**/*", async (route) => {
    if (route.request().resourceType() === "script") await scriptsMayLoad;
    await route.fallback();
  });
  await page.goto(`/shop/${shop.slug}`, { waitUntil: "commit" });
  await chooseTimeAndSubmit(page, /Confirm booking/);
  await expect(page.getByRole("heading", { name: "Booking confirmed" })).toBeVisible();

  const booked = new Date((await onlyBooking(shop.id)).starts_at);
  expect(booked.toLocaleDateString("en-CA")).toBe(bookingDate());
});

test("a prepaid booking is confirmed by Stripe and refunded when cancelled", async ({ page }) => {
  const shop = await createShopOnTrial({ prepay: "full" });
  const customer = await createUser("customer");

  await page.goto(`/auth?next=/shop/${shop.slug}`);
  await fillSignIn(page, customer.email);
  await expect(page).toHaveURL(`/shop/${shop.slug}`);
  await chooseTimeAndSubmit(page, /Pay \$40 & book/);
  await expect(page).toHaveURL(/\/account\?paid=1/);

  const unpaid = await onlyBooking(shop.id);
  expect(unpaid).toMatchObject({ payment_status: "awaiting_payment", amount_due_cents: 4000 });

  const checkout = stripeCalls(
    (c) => c.path === "checkout/sessions" && c.params["metadata[booking_id]"] === unpaid.id,
  )[0]!;
  const payableUntil = Number(checkout.params["expires_at"]) * 1000;
  expect(payableUntil).toBeLessThan(new Date(unpaid.hold_expires_at!).getTime());

  await sendBookingPaidEvent(unpaid);
  await page.reload();
  await expect(page.getByText("Paid $40.00")).toBeVisible();

  await cancelOnlyBooking(page);
  const refunds = stripeCalls(
    (c) => c.path === "refunds" && c.params["payment_intent"] === `pi_${unpaid.id}`,
  );
  expect(refunds.map((c) => c.params)).toEqual([
    { payment_intent: `pi_${unpaid.id}`, amount: "4000", reverse_transfer: "true" },
  ]);
  expect(await onlyBooking(shop.id)).toMatchObject({
    status: "cancelled",
    payment_status: "refunded",
    refunded_cents: 4000,
  });
});

test("/shop?slug redirects to the shop", async ({ page }) => {
  const shop = await createShopOnTrial();

  await page.goto(`/shop?slug=${shop.slug}`);
  await expect(page).toHaveURL(`/shop/${shop.slug}`);
  await expect(page.getByRole("heading", { level: 1, name: shop.name })).toBeVisible();
});

test("/shop with a non-string slug shows the list", async ({ page }) => {
  await page.goto("/shop?slug=123");
  await expect(page.getByRole("heading", { level: 1, name: "Browse shops" })).toBeVisible();
  await expect(page.getByText(/Couldn't load shops|Something went wrong/)).toHaveCount(0);
});
