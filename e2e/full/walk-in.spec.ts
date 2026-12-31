import { addDays, toInstant, toShopDate } from "../../src/lib/booking-time";
import { admin, createShopOnTrial, expect, fillSignIn, test } from "./helpers";

const SHOP_ZONE = "America/New_York";

// The front-desk device is set to the wrong zone, three hours behind the shop.
test.use({ timezoneId: "America/Los_Angeles" });

test("a walk-in signs in on the shop's clock and the owner marks them completed", async ({
  page,
}) => {
  const shop = await createShopOnTrial({ timeZone: SHOP_ZONE });
  const tomorrow = addDays(toShopDate(new Date(), SHOP_ZONE), 1);
  const walkIn = () => admin.from("bookings").select("*").eq("shop_id", shop.id).single();

  await page.goto(`/shop/${shop.slug}/walk-in`);
  // Clicks before the page is interactive are lost, so click until the next step shows.
  await expect(async () => {
    await page.getByRole("button", { name: /Test Cut/ }).click();
    await expect(page.getByText("2. Pick an open time")).toBeVisible({ timeout: 1_000 });
  }).toPass();
  await expect(page.getByText("First available")).toHaveCount(0);
  await page.getByRole("button", { name: "Tomorrow" }).click();
  await page.getByRole("button", { name: "9:00 AM", exact: true }).click();
  await page.getByLabel("Your name").fill("Wanda Walk-in");
  await page.getByLabel("Phone number").fill("(555) 010-0100");
  await page.getByRole("button", { name: /Sign in for 9:00 AM/ }).click();
  await expect(page.getByRole("heading", { name: "You're checked in" })).toBeVisible();
  await expect(page.getByText(/9:00\sAM/)).toBeVisible();

  const { data: booking } = await walkIn();
  const { data: barber } = await admin
    .from("providers")
    .select("id")
    .eq("shop_id", shop.id)
    .single();
  expect(booking!.provider_id).toBe(barber!.id);
  expect(booking).toMatchObject({ source: "walk_in", status: "confirmed" });
  expect(new Date(booking!.starts_at)).toEqual(toInstant(tomorrow, "09:00", SHOP_ZONE));

  await page.goto("/auth?next=/provider");
  await fillSignIn(page, shop.owner.email);
  await page.locator('input[type="date"]').fill(tomorrow);
  await expect(page.getByText(/Wanda Walk-in/)).toBeVisible();
  await page.getByRole("button", { name: "Mark completed" }).click();
  await expect(page.getByText("Appointment marked completed.")).toBeVisible();
  expect((await walkIn()).data?.status).toBe("completed");
});
