import type { Page } from "@playwright/test";

import { admin, callServerFn, createShopOnTrial, createUser, expect, fillSignIn } from "./helpers";
import { fillSignUp, sendSubscriptionEvent, test, uniqueEmail } from "./helpers";
import type { TestShop } from "./helpers";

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
  await expect(page.getByText("With Olive Owner")).toBeVisible();
  await expect(page.getByRole("button", { name: "No preference" })).toHaveCount(0);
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

  // The client chose nobody, so the appointment is the shop's one barber's.
  const { data: booking } = await admin
    .from("bookings")
    .select("provider:providers(display_name)")
    .eq("shop_id", shop!.id)
    .single();
  expect(booking).toEqual({ provider: { display_name: "Olive Owner" } });
  await page.goto("/provider");
  await page.locator('input[type="date"]').fill(bookingDate());
  await expect(page.getByText(/Casey Customer/)).toBeVisible();
});

const OWNER_FUNCTIONS = "/src/lib/owner.functions.ts";
const ONE_BARBER = "threw A shop has one barber. Another barber needs a shop of their own.";

async function openProfile(page: Page, shop: TestShop) {
  await page.goto("/auth?next=/owner");
  await fillSignIn(page, shop.owner.email);
  await page.getByRole("button", { name: "Skip tour" }).click();
  await page.getByRole("tab", { name: "Your profile" }).click();
}

test("the barber renames themselves, and stops and starts taking bookings", async ({ page }) => {
  const shop = await createShopOnTrial();
  await openProfile(page, shop);
  await expect(page.getByRole("button", { name: /Add|invite/i })).toHaveCount(0);
  await expect(page.getByText(/team|booth/i)).toHaveCount(0);

  await page.getByRole("button", { name: "Rename" }).click();
  await page.getByLabel("New name").fill("Samira Stylist");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Samira Stylist", { exact: true })).toBeVisible();

  const visitor = await page.context().newPage();
  await visitor.goto(`/shop/${shop.slug}`);
  await expect(visitor.getByText("With Samira Stylist")).toBeVisible();

  const warning = page.getByText("Customers can't book yet");
  await expect(warning).toBeHidden();
  await page.getByRole("button", { name: "Stop bookings" }).click();
  await expect(warning).toBeVisible();
  await visitor.reload();
  await expect(visitor.getByText("This shop isn't taking bookings right now.")).toBeVisible();
  await visitor.close();
  await page.getByRole("button", { name: "Take bookings" }).click();
  await expect(warning).toBeHidden();
});

test("a second barber is refused, and a former one stays off", async ({ page }) => {
  const shop = await createShopOnTrial();
  const { data: former, error } = await admin
    .from("providers")
    .insert({ shop_id: shop.id, display_name: "Former Barber", is_active: false })
    .select("id")
    .single();
  if (error) throw error;
  await openProfile(page, shop);
  await expect(page.getByText("Test Provider", { exact: true })).toBeVisible();
  await expect(page.getByText("Former Barber")).toHaveCount(0);

  const add = { shopId: shop.id, displayName: "Ana" };
  const start = { providerId: former.id, isActive: true };
  expect(await callServerFn(page, OWNER_FUNCTIONS, "createProvider", add)).toBe(ONE_BARBER);
  expect(await callServerFn(page, OWNER_FUNCTIONS, "updateProvider", start)).toBe(ONE_BARBER);
  const { data } = await admin.from("providers").select("is_active").eq("shop_id", shop.id);
  expect(data!.filter((p) => p.is_active)).toHaveLength(1);
  expect(data).toHaveLength(2);
});

test("a barber who stops can start again, with an older barber on record", async ({ page }) => {
  const shop = await createShopOnTrial();
  const { error } = await admin.from("providers").insert({
    shop_id: shop.id,
    display_name: "Former Barber",
    is_active: false,
    created_at: "2020-01-01T00:00:00Z",
  });
  if (error) throw error;
  await openProfile(page, shop);
  await page.getByRole("button", { name: "Stop bookings for Test Provider" }).click();
  await page.getByRole("button", { name: "Take bookings for Test Provider" }).click();
  await expect(page.getByRole("button", { name: "Stop bookings for Test Provider" })).toBeVisible();
  await expect(page.getByText("Former Barber")).toHaveCount(0);
});

test("a shop whose barber wasn't saved asks for the name", async ({ page }) => {
  const shop = await createShopOnTrial();
  await admin.from("providers").delete().eq("shop_id", shop.id);
  await openProfile(page, shop);
  await page.getByLabel("Your name, as customers will see it").fill("Ana");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("button", { name: "Stop bookings" })).toBeVisible();
  // It's the owner, so their own calendar and schedule work.
  const { data } = await admin.from("providers").select("display_name, user_id");
  expect(data).toContainEqual({ display_name: "Ana", user_id: shop.owner.id });
});

test("an old booth renter invite opens nothing", async ({ page }) => {
  const response = await page.goto("/booth-invite/7f0c3c62-3f0e-4d55-9c39-0a1c7a7a2a11");
  expect(response!.status()).toBe(404);
});
