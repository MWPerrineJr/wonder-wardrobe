import type { Page } from "@playwright/test";

import { admin, createShopOnTrial, createUser, expect, fillSignIn, fillSignUp } from "./helpers";
import { sendSubscriptionEvent, test, uniqueEmail } from "./helpers";

const DAYS_AHEAD = 3;

function bookingDate(): string {
  const date = new Date();
  date.setDate(date.getDate() + DAYS_AHEAD);
  return date.toLocaleDateString("en-CA");
}

async function book(page: Page, slug: string, customerEmail: string) {
  await page.goto(`/auth?next=/shop/${slug}`);
  await fillSignIn(page, customerEmail);
  await expect(page).toHaveURL(`/shop/${slug}`);
  await page.locator('input[type="date"]').fill(bookingDate());
  await page.getByRole("button", { name: "10:00 AM" }).click();
  await page.getByPlaceholder("John Doe").fill("Casey Customer");
  await page.getByPlaceholder("(555) 000-0000").fill("(555) 010-0000");
  await page.getByRole("button", { name: /Confirm booking/ }).click();
  await expect(page.getByRole("heading", { name: "Booking confirmed" })).toBeVisible();
}

test("a brand-new shop can be booked, and its owner sees the booking", async ({
  page,
  browser,
}) => {
  const slug = `bookable-${Date.now()}`;
  await page.goto("/onboarding/owner");
  await fillSignUp(page, uniqueEmail("new-owner"), "Olive Owner");
  await page.getByPlaceholder("The Sharp Edge").fill("Bookable Shop");
  await page.getByPlaceholder("the-sharp-edge").fill(slug);
  await expect(page.getByLabel("Your name, as customers will see it")).toHaveValue("Olive Owner");
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL("/owner/subscribe");

  const { data: shop } = await admin.from("shops").select("id").eq("slug", slug).single();
  await sendSubscriptionEvent({ shopId: shop!.id, subscriptionId: `sub_${slug}` });

  const customer = await createUser("customer");
  const customerContext = await browser.newContext();
  await book(await customerContext.newPage(), slug, customer.email);
  await customerContext.close();

  // Booked with "any provider", so it is on nobody's personal schedule.
  await page.goto("/provider");
  await page.locator('input[type="date"]').fill(bookingDate());
  await expect(page.getByText(/Casey Customer/)).toBeVisible();
  await expect(page.getByText("Any provider")).toBeVisible();
});

test("an owner adds, renames and switches off providers", async ({ page }) => {
  const shop = await createShopOnTrial();
  await page.goto("/auth?next=/owner");
  await fillSignIn(page, shop.owner.email);
  await page.getByRole("button", { name: "Skip tour" }).click();
  await page.getByRole("tab", { name: "Team" }).click();

  await page.getByLabel("Provider name").fill("Sam Stylist");
  await page.getByRole("button", { name: "Add provider" }).click();
  await page.getByRole("button", { name: "Add to plan" }).click();
  await expect(page.getByText("Sam Stylist", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Rename Sam Stylist" }).click();
  await page.getByLabel("New name for Sam Stylist").fill("Samira Stylist");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Samira Stylist", { exact: true })).toBeVisible();

  const visitor = await page.context().newPage();
  await visitor.goto(`/shop/${shop.slug}`);
  await expect(visitor.getByText("Samira Stylist").first()).toBeVisible();
  await visitor.close();

  const warning = page.getByText("Customers can't book yet");
  await expect(warning).toBeHidden();
  await page.getByRole("button", { name: "Stop bookings for Samira Stylist" }).click();
  await expect(page.getByRole("button", { name: "Take bookings for Samira" })).toBeVisible();
  await page.getByRole("button", { name: "Stop bookings for Test Provider" }).click();
  await expect(warning).toBeVisible();
});
