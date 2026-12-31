import { randomUUID } from "node:crypto";

import { addDays, toShopDate } from "../../src/lib/booking-time";
import type { Page } from "@playwright/test";

import {
  addBooking,
  admin,
  callServerFn,
  createShopOnTrial,
  createUser,
  expect,
  fillSignIn,
  test,
} from "./helpers";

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
  const waiting = await admin
    .from("phone_payments")
    .insert({
      shop_id: shop.id,
      request_id: randomUUID(),
      processor: "stripe",
      environment: "sandbox",
      amount_cents: 4000,
      sale: { subtotal_cents: 4000, due_cents: 4000, tip_cents: 0 },
      items: [],
      expires_at: new Date(Date.now() + 1_800_000).toISOString(),
    })
    .select("token")
    .single();
  if (waiting.error) throw new Error(waiting.error.message);

  await page.goto("/account");
  await fillSignIn(page, shop.owner.email);
  await expect(page.getByRole("button", { name: "Delete my account" })).toBeVisible();

  const outcomes = await page.evaluate(
    async ({ shopId, serviceId, date, token }) => {
      // Vite serves the app's own modules, so the page loads each server
      // function's client half, which sends the signed-in owner's token.
      type ServerFn = (input: { data: unknown }) => Promise<unknown>;
      const load = (path: string): Promise<Record<string, ServerFn>> =>
        import(/* @vite-ignore */ path);
      const billing = await load("/src/lib/billing.functions.ts");
      const owner = await load("/src/lib/owner.functions.ts");
      const payouts = await load("/src/lib/payouts.functions.ts");
      const fee = await load("/src/lib/processing-fee.functions.ts");
      const booking = await load("/src/lib/booking.functions.ts");
      const walkIn = await load("/src/lib/walk-in.functions.ts");
      const checkout = await load("/src/lib/checkout.functions.ts");
      const totals = await load("/src/lib/daily-totals.functions.ts");
      const expenses = await load("/src/lib/expenses.functions.ts");
      const month = await load("/src/lib/month-totals.functions.ts");
      const accountant = await load("/src/lib/accountant-file.functions.ts");
      const links = await load("/src/lib/payment-links.functions.ts");
      const phone = await load("/src/lib/phone-payments.functions.ts");
      const contacts = await load("/src/lib/client-contacts.functions.ts");
      const requestId = crypto.randomUUID();
      const expense = { shopId, amountCents: 100, category: "rent", supplier: "" };
      const expenseId = crypto.randomUUID();
      const repeatingId = expenseId;
      const correction = { shopId, saleId: crypto.randomUUID(), requestId };
      const sandbox = { shopId, environment: "sandbox" };
      const visit = { shopId, serviceId, date, time: "10:00", customerName: "Tess Test" };
      const calls: Record<string, () => Promise<unknown>> = {
        createCheckoutSession: () =>
          billing.createCheckoutSession({ data: { ...sandbox, priceId: "analytics_monthly" } }),
        // One more barber on a running plan changes what Stripe charges.
        createProvider: () =>
          owner.createProvider({ data: { shopId, displayName: "Ana", agreedBarbers: 2 } }),
        cancelSubscription: () => billing.cancelSubscription({ data: sandbox }),
        createPortalSession: () => billing.createPortalSession({ data: sandbox }),
        startPayoutOnboarding: () => payouts.startPayoutOnboarding({ data: sandbox }),
        refreshPayoutAccount: () => payouts.refreshPayoutAccount({ data: sandbox }),
        createPayoutLoginLink: () => payouts.createPayoutLoginLink({ data: sandbox }),
        acceptCurrentProcessingFee: () =>
          fee.acceptCurrentProcessingFee({
            data: { shopId, rateBasisPoints: 290, fixedCents: 30 },
          }),
        getCheckout: () => checkout.getCheckout({ data: { shopId, bookingId: null } }),
        completeSale: () =>
          checkout.completeSale({
            data: {
              shopId,
              bookingId: null,
              requestId,
              lines: [{ type: "service", serviceId, quantity: 1, providerId: null }],
              discountCents: 0,
              tipCents: 0,
              tipProviderId: null,
              payments: [{ method: "cash", amountCents: 4000 }],
              expectedDueCents: 4000,
            },
          }),
        startPhonePayment: () =>
          phone.startPhonePayment({
            data: {
              shopId,
              bookingId: null,
              requestId,
              lines: [{ type: "service", serviceId, quantity: 1, providerId: null }],
              discountCents: 0,
              tipProviderId: null,
              expectedDueCents: 4000,
            },
          }),
        checkPhonePayment: () =>
          phone.checkPhonePayment({ data: { shopId, paymentId: requestId } }),
        cancelPhonePayment: () =>
          phone.cancelPhonePayment({ data: { shopId, paymentId: requestId } }),
        getPhoneTicket: () => phone.getPhoneTicket({ data: { token } }),
        openPhonePaymentPage: () => phone.openPhonePaymentPage({ data: { token, tipCents: 0 } }),
        refundPhoneSale: () =>
          totals.refundPhoneSale({ data: { ...correction, itemIds: [], tipCents: 1 } }),
        getPhoneMoneyOwed: () => totals.getPhoneMoneyOwed({ data: { shopId } }),
        retryPhoneRefunds: () => totals.retryPhoneRefunds({ data: { shopId } }),
        savePaymentLinks: () =>
          links.savePaymentLinks({
            data: { shopId, links: { cash_app: "$x", venmo: "", paypal: "", square: "" } },
          }),
        getDaySales: () => totals.getDaySales({ data: { shopId } }),
        voidSale: () => totals.voidSale({ data: correction }),
        refundSale: () =>
          totals.refundSale({
            data: { ...correction, itemIds: [], tipCents: 1, method: "cash" },
          }),
        closeDay: () => totals.closeDay({ data: { shopId, date, countedCashCents: 0, note: "" } }),
        getMonthTotals: () => month.getMonthTotals({ data: { shopId } }),
        getAccountantFile: () => accountant.getAccountantFile({ data: { shopId } }),
        getExpenses: () => expenses.getExpenses({ data: { shopId } }),
        addExpense: () => expenses.addExpense({ data: { ...expense, date, note: "" } }),
        changeExpense: () =>
          expenses.changeExpense({ data: { ...expense, expenseId, date, note: "" } }),
        deleteExpense: () => expenses.deleteExpense({ data: { shopId, expenseId } }),
        addRepeatingExpense: () =>
          expenses.addRepeatingExpense({ data: { ...expense, startDate: date } }),
        changeRepeatingExpense: () =>
          expenses.changeRepeatingExpense({ data: { ...expense, repeatingId, dayOfMonth: 1 } }),
        stopRepeatingExpense: () =>
          expenses.stopRepeatingExpense({ data: { shopId, repeatingId } }),
        recordClientContact: () =>
          contacts.recordClientContact({ data: { shopId, clientKey: crypto.randomUUID() } }),
        undoClientContact: () =>
          contacts.undoClientContact({ data: { shopId, contactId: crypto.randomUUID() } }),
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
    { shopId: shop.id, serviceId: service.data.id, date, token: waiting.data.token },
  );

  expect(outcomes).toEqual({
    createCheckoutSession: `threw ${REFUSED}`,
    createProvider: `threw ${REFUSED}`,
    cancelSubscription: `threw ${REFUSED}`,
    createPortalSession: `threw ${REFUSED}`,
    startPayoutOnboarding: `threw ${REFUSED}`,
    refreshPayoutAccount: `threw ${REFUSED}`,
    createPayoutLoginLink: `threw ${REFUSED}`,
    acceptCurrentProcessingFee: `threw ${REFUSED}`,
    getCheckout: `threw ${REFUSED}`,
    completeSale: `threw ${REFUSED}`,
    startPhonePayment: `threw ${REFUSED}`,
    checkPhonePayment: `threw ${REFUSED}`,
    cancelPhonePayment: `threw ${REFUSED}`,
    // The client's page: as if the link didn't exist.
    getPhoneTicket: "returned null",
    openPhonePaymentPage: "threw This payment link isn't valid.",
    refundPhoneSale: `threw ${REFUSED}`,
    getPhoneMoneyOwed: `threw ${REFUSED}`,
    retryPhoneRefunds: `threw ${REFUSED}`,
    savePaymentLinks: `threw ${REFUSED}`,
    getDaySales: `threw ${REFUSED}`,
    voidSale: `threw ${REFUSED}`,
    refundSale: `threw ${REFUSED}`,
    closeDay: `threw ${REFUSED}`,
    getMonthTotals: `threw ${REFUSED}`,
    getAccountantFile: `threw ${REFUSED}`,
    getExpenses: `threw ${REFUSED}`,
    addExpense: `threw ${REFUSED}`,
    changeExpense: `threw ${REFUSED}`,
    deleteExpense: `threw ${REFUSED}`,
    addRepeatingExpense: `threw ${REFUSED}`,
    changeRepeatingExpense: `threw ${REFUSED}`,
    stopRepeatingExpense: `threw ${REFUSED}`,
    recordClientContact: `threw ${REFUSED}`,
    undoClientContact: `threw ${REFUSED}`,
    createBooking: "threw Shop not found",
    createWalkInBooking: "threw Shop not found",
  });
  const bookings = await admin
    .from("bookings")
    .select("id", { count: "exact", head: true })
    .eq("shop_id", shop.id);
  expect(bookings.count).toBe(0);
});

async function signIn(page: Page, email: string) {
  await page.goto("/account");
  await fillSignIn(page, email);
  await expect(page.getByRole("button", { name: "Delete my account" })).toBeVisible();
}

// Spec R28: cancelling refunds the payment, so neither the shop nor the
// customer can cancel, or change, the other kind of shop's booking.
test("on a live address, a test shop's booking can't be changed or cancelled", async ({
  page,
  browser,
}) => {
  const shop = await createShopOnTrial();
  const marked = await admin.from("shops").update({ is_test: true }).eq("id", shop.id);
  if (marked.error) throw new Error(marked.error.message);
  const customer = await createUser("customer");
  const booking = await addBooking(shop, customer.id, new Date(Date.now() + 72 * 3_600_000), {
    status: "confirmed",
  });

  await test.step("the owner can't cancel or complete it", async () => {
    await signIn(page, shop.owner.email);
    for (const status of ["cancelled", "completed"]) {
      expect(
        await callServerFn(page, "/src/lib/provider.functions.ts", "setBookingStatus", {
          bookingId: booking.id,
          status,
        }),
      ).toBe(`threw ${REFUSED}`);
    }
  });

  await test.step("the customer can't cancel it", async () => {
    const customerPage = await browser.newPage();
    await signIn(customerPage, customer.email);
    expect(
      await callServerFn(customerPage, "/src/lib/account.functions.ts", "cancelMyBooking", {
        bookingId: booking.id,
      }),
    ).toBe(`threw ${REFUSED}`);
    await customerPage.close();
  });

  const after = await admin.from("bookings").select("status").eq("id", booking.id).single();
  expect(after.data?.status).toBe("confirmed");
});

// Spec R28: test shops never count as real sign-ups on the live site's admin
// registry, whatever the preview's webhooks do to their plan state.
test("the admin sign-up registry leaves out test shops", async ({ page }) => {
  const realShop = await createShopOnTrial();
  const testShop = await createShopOnTrial();
  const marked = await admin.from("shops").update({ is_test: true }).eq("id", testShop.id);
  if (marked.error) throw new Error(marked.error.message);
  for (const shop of [realShop, testShop]) {
    const signup = await admin.from("owner_signups").insert({
      shop_id: shop.id,
      owner_id: shop.owner.id,
      shop_name: shop.name,
      shop_slug: shop.slug,
      plan_state: "trialing",
    });
    if (signup.error) throw new Error(signup.error.message);
  }
  const operator = await createUser("admin");
  const role = await admin.from("user_roles").insert({ user_id: operator.id, role: "admin" });
  if (role.error) throw new Error(role.error.message);

  await signIn(page, operator.email);
  const registry = await callServerFn(
    page,
    "/src/lib/admin.functions.ts",
    "listOwnerSignups",
    undefined,
  );
  expect(registry).toContain(`"shopId":"${realShop.id}"`);
  expect(registry).not.toContain(testShop.id);
});
