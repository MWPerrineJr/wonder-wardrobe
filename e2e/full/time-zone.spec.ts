import { randomUUID } from "node:crypto";

import { addDays, toInstant, toShopDate } from "../../src/lib/booking-time";
import { addBooking, admin, createShopOnTrial, createUser, expect, fillSignIn } from "./helpers";
import { fillSignUp, test, uniqueEmail } from "./helpers";

const SHOP_ZONE = "America/New_York";
const HALF_A_YEAR_IN_DAYS = 182; // So the clocks change between now and the appointment.

// Everyone here is three hours behind the shop.
test.use({ timezoneId: "America/Los_Angeles" });

test("a customer in another time zone books the time on the shop's clock", async ({ page }) => {
  const shop = await createShopOnTrial({ timeZone: SHOP_ZONE });
  const customer = await createUser("customer");
  const date = addDays(toShopDate(new Date(), SHOP_ZONE), HALF_A_YEAR_IN_DAYS);

  await page.goto(`/auth?next=/shop/${shop.slug}`);
  await fillSignIn(page, customer.email);
  await expect(page).toHaveURL(`/shop/${shop.slug}`);
  await page.locator('input[type="date"]').fill(date);
  await expect(page.getByText(/Times are on the shop's clock/)).toBeVisible();
  await page.getByRole("button", { name: "9:00 AM", exact: true }).click();
  await page.getByPlaceholder("John Doe").fill("Casey Customer");
  await page.getByPlaceholder("(555) 000-0000").fill("(555) 010-0000");
  await page.getByRole("button", { name: /Confirm booking/ }).click();

  await expect(page.getByRole("heading", { name: "Booking confirmed" })).toBeVisible();
  await expect(page.getByText(/9:00\sAM E[SD]T/)).toBeVisible();

  const { data: booking } = await admin
    .from("bookings")
    .select("starts_at")
    .eq("shop_id", shop.id)
    .single();
  expect(new Date(booking!.starts_at)).toEqual(toInstant(date, "09:00", SHOP_ZONE));

  await page.goto("/account");
  await expect(page.getByText(/9:00\sAM E[SD]T/)).toBeVisible();
});

test("an owner who is travelling sees appointments on the shop's day and clock", async ({
  page,
}) => {
  const shop = await createShopOnTrial({ timeZone: SHOP_ZONE });
  const customer = await createUser("customer");
  const date = addDays(toShopDate(new Date(), SHOP_ZONE), 3);
  // Just after midnight at the shop is still the day before where the owner is.
  await addBooking(shop, customer.id, toInstant(date, "00:30", SHOP_ZONE));

  await page.goto("/auth?next=/provider");
  await fillSignIn(page, shop.owner.email);
  await page.locator('input[type="date"]').fill(date);
  await expect(page.getByText(/12:30\sAM – 1:00\sAM/)).toBeVisible();

  await page.goto("/owner");
  await page.getByRole("button", { name: "Skip tour" }).click();
  await page.getByRole("tab", { name: "Clients" }).click();
  await page.getByText("Casey Customer").click();
  await expect(page.getByRole("dialog").getByText(/12:30\sAM/)).toBeVisible();
});

test("an owner can change their shop's time zone", async ({ page }) => {
  const shop = await createShopOnTrial({ timeZone: SHOP_ZONE });
  await page.goto("/auth?next=/owner");
  await fillSignIn(page, shop.owner.email);
  await page.getByRole("button", { name: "Skip tour" }).click();
  await page.getByRole("tab", { name: "Hours" }).click();
  await page.getByLabel("Time zone").selectOption("America/Denver");
  await page.getByRole("button", { name: "Save schedule" }).click();
  await expect(page.getByText("Schedule saved.")).toBeVisible();

  const { data } = await admin.from("shops").select("timezone").eq("id", shop.id).single();
  expect(data?.timezone).toBe("America/Denver");
});

test("a new shop starts on the time zone of the owner's device", async ({ page }) => {
  const slug = `zone-${randomUUID().slice(0, 8)}`;
  await page.goto("/onboarding/owner");
  await fillSignUp(page, uniqueEmail("zone-owner"), "Olive Owner");
  await page.getByPlaceholder("The Sharp Edge").fill("Zone Shop");
  await page.getByPlaceholder("the-sharp-edge").fill(slug);
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL("/owner/subscribe");

  const { data } = await admin.from("shops").select("timezone").eq("slug", slug).single();
  expect(data?.timezone).toBe("America/Los_Angeles");
});

test.describe("on a device whose date is never the shop's date", () => {
  test.use({ timezoneId: "Pacific/Pago_Pago" });

  test("the schedule opens on the shop's today", async ({ page }) => {
    // 25 hours ahead of the device, so the two are on different days at any time.
    const shop = await createShopOnTrial({ timeZone: "Pacific/Kiritimati" });
    const customer = await createUser("customer");
    await addBooking(shop, customer.id, new Date());

    await page.goto("/auth?next=/provider");
    await fillSignIn(page, shop.owner.email);
    await expect(page.locator('input[type="date"]')).toHaveValue(
      toShopDate(new Date(), "Pacific/Kiritimati"),
    );
    await expect(page.getByText("Casey Customer")).toBeVisible();

    await page.getByRole("button", { name: "Next day" }).click();
    await expect(page.getByText("Casey Customer")).toBeHidden();
    await page.getByRole("button", { name: "Today" }).first().click();
    await expect(page.getByText("Casey Customer")).toBeVisible();
  });
});
