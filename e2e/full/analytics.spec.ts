import { addDays, toInstant, toShopDate } from "../../src/lib/booking-time";
import {
  addBooking,
  admin,
  createShopOnTrial,
  createUser,
  expect,
  fillSignIn,
  runJob,
  test,
} from "./helpers";

const SHOP_ZONE = "America/Los_Angeles";
/** More shops than the daily job writes reports for in one run. */
const QUIET_SHOPS = 6;
const REVIEWS = [
  "Lovely cut and an easy booking.",
  "Friendly team, and I was seen on time.",
  "My colour came out exactly as I asked.",
];

test("the busiest hour is the hour on the shop's clock", async ({ page }) => {
  const shop = await createShopOnTrial({ timeZone: SHOP_ZONE });
  const customer = await createUser("customer");
  const date = addDays(toShopDate(new Date(), SHOP_ZONE), -2);
  await addBooking(shop, customer.id, toInstant(date, "09:00", SHOP_ZONE), {
    status: "completed",
  });
  const weekday = new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", {
    weekday: "short",
    timeZone: "UTC",
  });

  await page.goto("/auth?next=/owner/analytics");
  await fillSignIn(page, shop.owner.email);
  await expect(page.getByText(`Busiest slot: ${weekday} at 9a`)).toBeVisible();
});

test("the daily AI reports reach a shop behind others with nothing new", async () => {
  for (let i = 0; i < QUIET_SHOPS; i += 1) await createShopOnTrial();
  const shop = await createShopOnTrial();
  const { error } = await admin
    .from("customer_feedback")
    .insert(REVIEWS.map((message) => ({ shop_id: shop.id, rating: 5, message })));
  expect(error).toBeNull();

  await runJob("build-reports");

  const { data } = await admin.from("feedback_reports").select("summary").eq("shop_id", shop.id);
  expect(data).toEqual([{ summary: "Customers like the cuts." }]);
});

test("chart labels use the page's text color, not the color of their bar", async ({ page }) => {
  const shop = await createShopOnTrial();
  const customer = await createUser("customer");
  await addBooking(shop, customer.id, new Date(Date.now() - 24 * 60 * 60 * 1000), {
    status: "completed",
  });
  await page.goto("/auth?next=/owner/analytics");
  await fillSignIn(page, shop.owner.email);
  const heading = page.getByText("Stacked by status, with lost-booking rate overlaid.");
  const textColor = await heading.evaluate((text) => getComputedStyle(text).color);
  for (const label of ["Booked", "Pending", "Cancelled"]) {
    const name = page.locator(".recharts-legend-item-text").getByText(label, { exact: true });
    await expect(name).toHaveCSS("color", textColor);
  }
});
