import { randomUUID } from "node:crypto";

import {
  PROCESSING_FEE,
  PROCESSING_FEE_LABEL,
  PROCESSING_FEE_TERMS,
  processingFeeCents,
} from "../../src/lib/processing-fee";
import { payoutAccountRequest } from "../../src/lib/payout-account";
import { addDays, DEFAULT_TIME_ZONE, toShopDate } from "../../src/lib/booking-time";
import {
  acceptProcessingFee,
  addBooking,
  admin,
  bookingById,
  callServerFn,
  createShopOnTrial,
  createUser,
  expect,
  fillSignIn,
  injectFault,
  sendBookingPaidEvent,
  stripeCalls,
  test,
  type TestShop,
} from "./helpers";
import type { Page } from "@playwright/test";

const FEE_ON_40_DOLLARS = 146;
const CURRENT_RATE = {
  rateBasisPoints: PROCESSING_FEE.basisPoints,
  fixedCents: PROCESSING_FEE.fixedCents,
};

async function signIn(page: Page, email: string) {
  await page.goto("/account");
  await fillSignIn(page, email);
  await expect(page.getByRole("button", { name: "Delete my account" })).toBeVisible();
}

/** Books tomorrow at 10:00 through the server function, past what the page shows. */
async function bookDirectly(page: Page, shop: TestShop) {
  const service = await admin.from("services").select("id").eq("shop_id", shop.id).single();
  const outcome = await callServerFn(page, "/src/lib/booking.functions.ts", "createBooking", {
    shopId: shop.id,
    serviceId: service.data!.id,
    date: addDays(toShopDate(new Date(), DEFAULT_TIME_ZONE), 1),
    time: "10:00",
    customerName: "Casey Customer",
    customerPhone: "(555) 010-0101",
  });
  expect(outcome).toMatch(/^returned/);
  const booking = await admin.from("bookings").select("*").eq("shop_id", shop.id).single();
  return booking.data!;
}

const checkoutsFor = (bookingId: string) =>
  stripeCalls(
    (c) => c.path === "checkout/sessions" && c.params["metadata[booking_id]"] === bookingId,
  );

const connectPayouts = (page: Page, shop: TestShop) =>
  callServerFn(page, "/src/lib/payouts.functions.ts", "startPayoutOnboarding", {
    shopId: shop.id,
    environment: "sandbox",
  });

const accountsCreatedFor = (shop: TestShop) =>
  stripeCalls((c) => c.path === "v2/core/accounts" && JSON.stringify(c.params).includes(shop.id));

async function acceptancesOf(shop: TestShop) {
  const { data } = await admin
    .from("processing_fee_acceptances")
    .select("accepted_by, rate_basis_points, fixed_cents")
    .eq("shop_id", shop.id);
  return data;
}

test("an online payment takes the fee from the shop, not from the client", async ({ page }) => {
  const shop = await createShopOnTrial({ prepay: "full" });
  const customer = await createUser("customer");
  await signIn(page, customer.email);

  const booking = await bookDirectly(page, shop);

  expect(booking).toMatchObject({
    payment_status: "awaiting_payment",
    amount_due_cents: 4000,
    processing_fee_cents: FEE_ON_40_DOLLARS,
  });
  const [checkout] = checkoutsFor(booking.id);
  expect(checkout!.params["line_items[0][price_data][unit_amount]"]).toBe("4000");
  expect(checkout!.params["payment_intent_data[application_fee_amount]"]).toBe(
    String(FEE_ON_40_DOLLARS),
  );
});

for (const [when, acceptedBasisPoints] of [
  ["until its owner accepts the fee", null],
  ["once the fee is higher than its owner accepted", PROCESSING_FEE.basisPoints - 1],
] as const) {
  test(`a shop takes no online payment ${when}`, async ({ page }) => {
    const shop = await createShopOnTrial({ prepay: "full", feeAccepted: false });
    if (acceptedBasisPoints !== null) await acceptProcessingFee(shop, acceptedBasisPoints);
    const customer = await createUser("customer");
    await signIn(page, customer.email);

    const context = await callServerFn(page, "/src/lib/booking.functions.ts", "getBookingContext", {
      slug: shop.slug,
    });
    expect(context).toContain('"mode":"full"');
    expect(context).toContain('"enabled":false');

    const booking = await bookDirectly(page, shop);
    expect(booking).toMatchObject({ payment_status: "not_required", processing_fee_cents: null });
    expect(checkoutsFor(booking.id)).toEqual([]);
  });
}

test("an owner must accept the fee before connecting payouts", async ({ page }) => {
  const shop = await createShopOnTrial();
  await signIn(page, shop.owner.email);

  await test.step("the server refuses to start without it", async () => {
    expect(await connectPayouts(page, shop)).toBe(
      "threw Accept the processing fee before connecting payouts.",
    );
  });

  await test.step("the payments screen explains it and waits for the box", async () => {
    await page.goto("/owner");
    await page.getByRole("button", { name: "Skip tour" }).click();
    await page.getByRole("tab", { name: "Payments" }).click();
    await expect(page.getByText(/2\.9% \+ 30¢ of each payment, including any tip/)).toBeVisible();
    await expect(page.getByText(/On a \$50\.00 payment you receive \$48\.25/)).toBeVisible();
    await expect(page.getByText(/You don't have to use it/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Connect payouts" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Accept the fee" })).toBeDisabled();
  });

  await test.step("accepting saves who, and at what rate, then payouts can be connected", async () => {
    await page.getByLabel("I understand and accept the processing fee.").check();
    await page.getByRole("button", { name: "Accept the fee" }).click();
    await expect(page.getByText(/You accepted this fee on/)).toBeVisible();
    expect(await acceptancesOf(shop)).toEqual([
      { accepted_by: shop.owner.id, rate_basis_points: 290, fixed_cents: 30 },
    ]);
    await page.getByRole("button", { name: "Connect payouts" }).click();
    await expect(page).toHaveURL(/payouts=return/);
    await page.getByRole("tab", { name: "Payments" }).click();
    await expect(page.getByText("Ready to accept payments")).toBeVisible();
  });

  await test.step("Stripe was asked for one account, and connecting again reuses it", async () => {
    expect(await connectPayouts(page, shop)).toMatch(/^returned \{"url":/);

    expect(accountsCreatedFor(shop).map((c) => c.params)).toEqual([
      payoutAccountRequest(shop, { id: shop.owner.id, email: shop.owner.email }),
    ]);
    const links = stripeCalls(
      (c) => c.path === "account_links" && c.params["account"] === `acct_${shop.id}`,
    );
    expect(links).toHaveLength(2);
  });
});

test("a failed lookup never replaces a shop's payout account", async ({ page }) => {
  const shop = await createShopOnTrial({ prepay: "full" });
  const savedAccount = () =>
    admin.from("shop_payout_accounts").select("stripe_account_id").eq("shop_id", shop.id).single();
  const before = (await savedAccount()).data;
  await signIn(page, shop.owner.email);
  injectFault("payout-lookup-fails", shop.id);

  expect(await connectPayouts(page, shop)).toBe(
    'returned {"error":"Something went wrong, please try again."}',
  );

  expect(accountsCreatedFor(shop)).toEqual([]);
  expect((await savedAccount()).data).toEqual(before);
});

test("an owner without an email is told to add one before connecting payouts", async ({ page }) => {
  const shop = await createShopOnTrial();
  await acceptProcessingFee(shop);
  await signIn(page, shop.owner.email);
  injectFault("owner-has-no-email", shop.owner.id);

  expect(await connectPayouts(page, shop)).toBe(
    'returned {"error":"Add an email address to your account before connecting payouts."}',
  );
  expect(accountsCreatedFor(shop)).toEqual([]);
});

test("only the shop's owner can accept, and only the rate in force", async ({ page }) => {
  const shop = await createShopOnTrial();
  const accept = (data: unknown) =>
    callServerFn(page, "/src/lib/processing-fee.functions.ts", "acceptCurrentProcessingFee", data);

  const stranger = await createUser("stranger");
  await signIn(page, stranger.email);
  expect(await accept({ shopId: shop.id, ...CURRENT_RATE })).toBe("threw You don't own this shop.");
  expect(await accept({ shopId: randomUUID(), ...CURRENT_RATE })).toBe(
    "threw You don't own this shop.",
  );

  expect(
    await callServerFn(page, "/src/lib/processing-fee.functions.ts", "getFeeAcceptance", {
      shopId: shop.id,
    }),
  ).toBe("threw You don't own this shop.");

  await page.evaluate(() => localStorage.clear());
  await signIn(page, shop.owner.email);
  expect(await accept({ shopId: shop.id, ...CURRENT_RATE, rateBasisPoints: 100 })).toBe(
    "threw The processing fee has changed. Refresh this page to see it.",
  );
  expect(await acceptancesOf(shop)).toEqual([]);

  await accept({ shopId: shop.id, ...CURRENT_RATE });
  await accept({ shopId: shop.id, ...CURRENT_RATE });
  expect(await acceptancesOf(shop)).toHaveLength(1);
});

test("a payment refunded for coming too late gives the shop its fee back", async () => {
  const shop = await createShopOnTrial({ prepay: "full" });
  const customer = await createUser("customer");
  const booking = await addBooking(shop, customer.id, new Date(Date.now() + 72 * 3_600_000), {
    status: "cancelled",
    payment_status: "awaiting_payment",
    amount_due_cents: 4000,
    processing_fee_cents: processingFeeCents(4000),
    payment_environment: "sandbox",
    stripe_checkout_session_id: `cs_${shop.slug}`,
  });

  await sendBookingPaidEvent(booking);

  const refunds = stripeCalls(
    (c) => c.path === "refunds" && c.params["payment_intent"] === `pi_${booking.id}`,
  );
  expect(refunds.map((c) => c.params)).toEqual([
    {
      payment_intent: `pi_${booking.id}`,
      amount: "4000",
      reverse_transfer: "true",
      refund_application_fee: "true",
    },
  ]);
  expect(await bookingById(booking.id)).toMatchObject({
    payment_status: "refunded",
    processing_fee_cents: 0,
  });
});

test("the owners page and the Terms state the fee before anyone signs up", async ({ page }) => {
  await page.goto("/owners");
  const section = page.locator("#payments-and-fees");
  for (const sentence of Object.values(PROCESSING_FEE_TERMS)) {
    await expect(section.getByText(sentence)).toBeVisible();
  }

  await page.goto("/terms");
  await expect(page.getByText(`A processing fee of ${PROCESSING_FEE_LABEL} of`)).toBeVisible();
});
