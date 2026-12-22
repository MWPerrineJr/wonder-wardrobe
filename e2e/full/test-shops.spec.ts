import { addDays, toShopDate } from "../../src/lib/booking-time";
import { admin, createShopOnTrial, expect, fillSignIn, test } from "./helpers";

const SHOP_ZONE = "America/New_York";
const REFUSED = "This test shop only opens in the preview.";

// Spec R28: a test shop opens only on the preview. This address uses
// PAYMENTS_ENV, as the live site does, so a test shop's page and sitemap entry
// don't show here, while a real shop's do.
test("a test shop's page doesn't open on a live address", async ({ page }) => {
  const realShop = await createShopOnTrial();
  const testShop = await createShopOnTrial();
  const { error } = await admin.from("shops").update({ is_test: true }).eq("id", testShop.id);
  if (error) throw new Error(error.message);

  await test.step("a real shop's page opens", async () => {
    await page.goto(`/shop/${realShop.slug}`);
    await expect(page.getByRole("heading", { level: 1, name: realShop.name })).toBeVisible();
  });

  await test.step("the test shop's page says it isn't available, as an offline shop's does", async () => {
    await page.goto(`/shop/${testShop.slug}`);
    await expect(page.getByRole("heading", { name: "Shop not available" })).toBeVisible();
    await expect(page.getByText(testShop.name)).toHaveCount(0);
  });

  await test.step("the sitemap lists the real shop only", async () => {
    const response = await page.request.get("/sitemap.xml");
    expect(response.ok()).toBe(true);
    const sitemap = await response.text();
    expect(sitemap).toContain(`/shop/${realShop.slug}<`);
    expect(sitemap).not.toContain(`/shop/${testShop.slug}<`);
  });
});

// Spec R28: on a live address every payment and booking action refuses a test
// shop. Each server function is called straight from the signed-in owner's
// page, past the screens that would hide it, so each refusal is proved on its
// own: removing any one of them makes its line below fail.
test("on a live address, payment and booking actions refuse a test shop", async ({ page }) => {
  const shop = await createShopOnTrial({ timeZone: SHOP_ZONE });
  const marked = await admin.from("shops").update({ is_test: true }).eq("id", shop.id);
  if (marked.error) throw new Error(marked.error.message);
  const service = await admin.from("services").select("id").eq("shop_id", shop.id).single();
  if (service.error) throw new Error(service.error.message);
  const date = addDays(toShopDate(new Date(), SHOP_ZONE), 1);

  await page.goto("/account");
  await fillSignIn(page, shop.owner.email);
  await expect(page.getByRole("button", { name: "Delete my account" })).toBeVisible();

  const outcomes = await page.evaluate(
    async ({ shopId, serviceId, date }) => {
      // Vite serves the app's own modules, so the page loads each server
      // function's client half, which sends the signed-in owner's token.
      type ServerFn = (input: { data: unknown }) => Promise<unknown>;
      const load = (path: string): Promise<Record<string, ServerFn>> =>
        import(/* @vite-ignore */ path);
      const billing = await load("/src/lib/billing.functions.ts");
      const payouts = await load("/src/lib/payouts.functions.ts");
      const booking = await load("/src/lib/booking.functions.ts");
      const walkIn = await load("/src/lib/walk-in.functions.ts");
      const sandbox = { shopId, environment: "sandbox" };
      const visit = { shopId, serviceId, date, time: "10:00", customerName: "Tess Test" };
      const calls: Record<string, () => Promise<unknown>> = {
        createCheckoutSession: () =>
          billing.createCheckoutSession({ data: { ...sandbox, priceId: "analytics_monthly" } }),
        cancelSubscription: () => billing.cancelSubscription({ data: sandbox }),
        createPortalSession: () => billing.createPortalSession({ data: sandbox }),
        startPayoutOnboarding: () => payouts.startPayoutOnboarding({ data: sandbox }),
        refreshPayoutAccount: () => payouts.refreshPayoutAccount({ data: sandbox }),
        createPayoutLoginLink: () => payouts.createPayoutLoginLink({ data: sandbox }),
        createBooking: () =>
          booking.createBooking({ data: { ...visit, customerPhone: "(555) 010-0101" } }),
        createWalkInBooking: () =>
          walkIn.createWalkInBooking({ data: { ...visit, customerPhone: "(555) 010-0102" } }),
      };
      const results: Record<string, string> = {};
      for (const [name, call] of Object.entries(calls)) {
        try {
          results[name] = `returned ${JSON.stringify(await call())}`;
        } catch (thrown) {
          results[name] = `threw ${thrown instanceof Error ? thrown.message : String(thrown)}`;
        }
      }
      return results;
    },
    { shopId: shop.id, serviceId: service.data.id, date },
  );

  expect(outcomes).toEqual({
    createCheckoutSession: `threw ${REFUSED}`,
    cancelSubscription: `threw ${REFUSED}`,
    createPortalSession: `threw ${REFUSED}`,
    startPayoutOnboarding: `threw ${REFUSED}`,
    refreshPayoutAccount: `threw ${REFUSED}`,
    createPayoutLoginLink: `threw ${REFUSED}`,
    createBooking: "threw Shop not found",
    createWalkInBooking: "threw Shop not found",
  });
  const bookings = await admin
    .from("bookings")
    .select("id", { count: "exact", head: true })
    .eq("shop_id", shop.id);
  expect(bookings.count).toBe(0);
});
