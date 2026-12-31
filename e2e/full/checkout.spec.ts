import { randomUUID } from "node:crypto";

import type { Page } from "@playwright/test";

import {
  addBooking,
  admin,
  bookingById,
  callServerFn,
  createShopOnTrial,
  createUser,
  expect,
  fillSignIn,
  stripeCalls,
  test,
  type TestShop,
} from "./helpers";

const HOUR_MS = 60 * 60 * 1000;
const CHECKOUT = "/src/lib/checkout.functions.ts";
const TOTALS = "/src/lib/daily-totals.functions.ts";

/** Ends on the account page, signed in, so server functions can be called from it. */
async function signIn(page: Page, email: string, path?: string) {
  await page.goto("/account");
  await fillSignIn(page, email);
  await expect(page.getByRole("button", { name: "Delete my account" })).toBeVisible();
  if (path) await page.goto(path);
}

/** Today's appointment: $40.00, with $12.50 of it paid online unless told otherwise. */
async function todaysBooking(shop: TestShop, details: Parameters<typeof addBooking>[3] = {}) {
  const customer = await createUser("customer");
  return addBooking(shop, customer.id, new Date(), {
    status: "confirmed",
    payment_status: "paid",
    amount_paid_cents: 1250,
    paid_at: new Date(Date.now() - 48 * HOUR_MS).toISOString(),
    payment_environment: "sandbox",
    stripe_payment_intent_id: `pi_${randomUUID()}`,
    ...details,
  });
}

/** A ticket for the booked $40.00 service, all in cash, less the $12.50 deposit. */
function ticket(shop: TestShop, bookingId: string | null, changes: Record<string, unknown> = {}) {
  return {
    shopId: shop.id,
    bookingId,
    requestId: randomUUID(),
    lines: [{ type: "booked", providerId: null }],
    discountCents: 0,
    tipCents: 0,
    tipProviderId: null,
    payments: [{ method: "cash", amountCents: 2750 }],
    expectedDueCents: 2750,
    ...changes,
  };
}

const sell = (page: Page, input: unknown) => callServerFn(page, CHECKOUT, "completeSale", input);

async function salesOf(shop: TestShop) {
  const { data, error } = await admin
    .from("sales")
    .select("*, items:sale_items(*), payments:sale_payments(*)")
    .eq("shop_id", shop.id)
    .order("created_at");
  if (error) throw error;
  return data;
}

test("an owner checks a client out with a product, tax, tip and a split payment", async ({
  page,
}) => {
  const shop = await createShopOnTrial();
  await admin.from("shops").update({ tax_rate_thousandths: 8250 }).eq("id", shop.id);
  const booking = await todaysBooking(shop, { price_cents: 5000 });
  await signIn(page, shop.owner.email, "/provider");

  await page.getByRole("button", { name: "Check out" }).click();
  const dialog = page.getByRole("dialog", { name: "Check out: Casey Customer" });
  await dialog.getByLabel("Product name").fill("Beard oil");
  await dialog.getByLabel("Product price").fill("18");
  await dialog.getByRole("button", { name: "Add product" }).click();
  await dialog.getByLabel("Tip ($)").fill("10");
  // The design's example.
  await expect(dialog.getByTestId("to-pay")).toHaveText("$66.99");

  await dialog.getByRole("button", { name: "Split" }).click();
  await dialog.getByLabel("Cash ($)").fill("20");
  await dialog.getByLabel("Own card reader ($)").fill("46");
  await expect(dialog.getByRole("button", { name: /Finish sale/ })).toBeDisabled();
  await dialog.getByLabel("Own card reader ($)").fill("46.99");
  await dialog.getByRole("button", { name: "Finish sale: $66.99" }).click();

  await expect(page.getByText("Sale saved.")).toBeVisible();
  await expect(page.getByText(/^Checked out\./)).toBeVisible();
  await expect(page.getByRole("button", { name: "Mark cancelled" })).toHaveCount(0);
  const [sale, ...others] = await salesOf(shop);
  expect(others).toEqual([]);
  expect(sale).toMatchObject({
    booking_id: booking.id,
    total_cents: 7949,
    deposit_cents: 1250,
    due_cents: 6699,
    tax_cents: 149,
    tip_provider_name: "Test Provider",
  });
  expect(sale!.items.map((i) => [i.name, i.provider_name]).sort()).toEqual([
    ["Beard oil", null],
    ["Test Cut", "Test Provider"],
  ]);
  expect((await bookingById(booking.id)).status).toBe("completed");
});

test("a new sale with no appointment gets the cash discount only in cash", async ({ page }) => {
  const shop = await createShopOnTrial();
  await signIn(page, shop.owner.email, "/owner");
  await page.getByRole("button", { name: "Skip tour" }).click();
  await page.getByRole("tab", { name: "Sales" }).click();
  await page.getByLabel("Cash discount (%)").fill("4");
  await page.getByRole("button", { name: "Save checkout settings" }).click();
  await expect(page.getByText("Checkout settings saved.")).toBeVisible();

  await page.getByRole("button", { name: "New sale" }).click();
  const dialog = page.getByRole("dialog", { name: "New sale" });
  await dialog.getByLabel("Add service").selectOption({ label: "Test Cut ($40.00)" });
  await dialog.getByRole("button", { name: "Own card reader" }).click();
  await expect(dialog.getByTestId("to-pay")).toHaveText("$40.00");
  await expect(dialog.getByText("All in cash: $38.40")).toBeVisible();
  await dialog.getByRole("button", { name: "Cash", exact: true }).click();
  await dialog.getByRole("button", { name: "Finish sale: $38.40" }).click();
  await expect(page.getByText("Sale saved.")).toBeVisible();
  await expect(page.getByTestId("received")).toHaveText("$38.40");

  await page.goto(`/shop/${shop.slug}`);
  await expect(page.getByText(/get 4% off services and products/)).toBeVisible();
});

test("two checkouts at once, or the same one again, leave one sale", async ({ page }) => {
  const shop = await createShopOnTrial();
  const booking = await todaysBooking(shop);
  await signIn(page, shop.owner.email);

  const first = ticket(shop, booking.id);
  const outcomes = await Promise.all([
    sell(page, first),
    sell(page, first),
    sell(page, ticket(shop, booking.id)),
  ]);
  const saved = await salesOf(shop);
  expect(saved).toHaveLength(1);
  const again = await sell(page, { ...first, requestId: saved[0]!.request_id });
  expect(again).toContain(saved[0]!.id);
  expect(await sell(page, ticket(shop, booking.id))).toBe(
    "threw This appointment is already checked out.",
  );
  expect(outcomes.some((o) => o.startsWith("returned"))).toBe(true);
  expect(await salesOf(shop)).toHaveLength(1);
});

test("only the owner can check out, see, correct or download a shop's sales", async ({
  browser,
}) => {
  const shop = await createShopOnTrial();
  const otherShop = await createShopOnTrial();
  const booking = await todaysBooking(shop);
  const provider = await createUser("provider");
  await admin.from("providers").insert({
    shop_id: shop.id,
    user_id: provider.id,
    display_name: "Pat Provider",
    is_active: false,
  });
  const customer = await admin.auth.admin.getUserById(booking.customer_id!);
  const ids = { shopId: shop.id, saleId: randomUUID(), requestId: randomUUID() };

  for (const email of [otherShop.owner.email, provider.email, customer.data.user!.email!]) {
    const context = await browser.newContext();
    const page = await context.newPage();
    await signIn(page, email);
    for (const [path, name, input] of [
      [CHECKOUT, "getCheckout", { shopId: shop.id, bookingId: booking.id }],
      [CHECKOUT, "completeSale", ticket(shop, booking.id)],
      [TOTALS, "getDaySales", { shopId: shop.id }],
      [TOTALS, "voidSale", ids],
      [TOTALS, "refundSale", { ...ids, itemIds: [], tipCents: 1, method: "cash" }],
      [TOTALS, "closeDay", { shopId: shop.id, date: "2026-01-01", countedCashCents: 0, note: "" }],
      [TOTALS, "downloadSales", { shopId: shop.id }],
    ] as const) {
      expect
        .soft(await callServerFn(page, path, name, input), `${name} by ${email}`)
        .toBe("threw You don't own this shop.");
    }
    await context.close();
  }
  expect(await salesOf(shop)).toEqual([]);
});

test("the server refuses a ticket that doesn't match its own prices", async ({ page }) => {
  const shop = await createShopOnTrial();
  const otherShop = await createShopOnTrial();
  const booking = await todaysBooking(shop);
  const theirs = await todaysBooking(otherShop);
  const { data: theirProvider } = await admin
    .from("providers")
    .select("id")
    .eq("shop_id", otherShop.id)
    .single();
  const { data: theirService } = await admin
    .from("services")
    .select("id")
    .eq("shop_id", otherShop.id)
    .single();
  await signIn(page, shop.owner.email);

  const cash = (amountCents: number) => ({
    payments: [{ method: "cash", amountCents }],
    expectedDueCents: amountCents,
  });
  for (const [input, message] of [
    [
      ticket(shop, booking.id, cash(100)),
      "A price or setting just changed. Check the new total and try again.",
    ],
    [
      ticket(shop, booking.id, { payments: [{ method: "cash", amountCents: 2000 }] }),
      "The payments don't add up to the amount to pay.",
    ],
    [
      ticket(shop, booking.id, { discountCents: 3000, payments: [], expectedDueCents: -250 }),
      "The online deposit is more than the total. Lower the discount.",
    ],
    [
      ticket(shop, booking.id, { discountCents: 4001 }),
      "The discount is more than the services and products.",
    ],
    [
      ticket(shop, booking.id, {
        lines: [
          { type: "booked", providerId: null },
          { type: "booked", providerId: null },
        ],
      }),
      "The booked service can only be on the ticket once.",
    ],
    [ticket(shop, theirs.id), "Appointment not found"],
    [
      ticket(shop, booking.id, { lines: [{ type: "booked", providerId: theirProvider!.id }] }),
      "Selected provider does not belong to this shop",
    ],
    [
      ticket(shop, null, {
        lines: [{ type: "service", serviceId: theirService!.id, quantity: 1, providerId: null }],
      }),
      "That service isn't on your menu any more.",
    ],
  ] as const) {
    expect(await sell(page, input)).toBe(`threw ${message}`);
  }
  expect(await salesOf(shop)).toEqual([]);
  expect((await bookingById(booking.id)).status).toBe("confirmed");
});

for (const details of [
  { status: "cancelled" as const },
  { status: "no_show" as const },
  { status: "pending" as const, payment_status: "awaiting_payment", amount_paid_cents: 0 },
]) {
  test(`an appointment that is ${details.payment_status ?? details.status} can't be checked out`, async ({
    page,
  }) => {
    const shop = await createShopOnTrial();
    const booking = await todaysBooking(shop, details);
    await signIn(page, shop.owner.email);
    const due = 4000 - booking.amount_paid_cents;
    const input = ticket(shop, booking.id, {
      payments: [{ method: "cash", amountCents: due }],
      expectedDueCents: due,
    });
    expect(await sell(page, input)).toBe("threw This appointment can't be checked out.");
    await page.goto("/provider");
    await expect(page.getByText("Casey Customer")).toBeVisible();
    await expect(page.getByRole("button", { name: "Check out" })).toHaveCount(0);
  });
}

test("an offline shop can't check anyone out, but its owner can download the sales", async ({
  page,
}) => {
  const shop = await createShopOnTrial();
  const booking = await todaysBooking(shop);
  await signIn(page, shop.owner.email);
  expect(await sell(page, ticket(shop, booking.id))).toMatch(/^returned/);
  await admin.from("subscriptions").delete().eq("shop_id", shop.id);

  const refusal = "threw Your shop is offline. Choose a plan to check clients out.";
  expect(await sell(page, ticket(shop, null))).toBe(refusal);
  expect(await callServerFn(page, TOTALS, "getDaySales", { shopId: shop.id })).toBe(refusal);

  await page.goto("/owner");
  await expect(page.getByRole("heading", { name: "Your shop is offline" })).toBeVisible();
  await page.getByRole("button", { name: "Skip tour" }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download sales" }).click();
  const file = await (await download).createReadStream();
  let csv = "";
  for await (const chunk of file) csv += chunk;
  expect(csv).toContain("Test Cut");
  expect(csv).toContain(",40.00,12.50,27.50,0.00,0.00");
  expect(csv).not.toContain("Casey");
});

test("a checked out appointment can't be cancelled until its sale is voided", async ({ page }) => {
  const shop = await createShopOnTrial();
  const booking = await todaysBooking(shop);
  await signIn(page, shop.owner.email);
  expect(await sell(page, ticket(shop, booking.id))).toMatch(/^returned/);

  const cancel = () =>
    callServerFn(page, "/src/lib/provider.functions.ts", "setBookingStatus", {
      bookingId: booking.id,
      status: "cancelled",
    });
  const refunds = () =>
    stripeCalls(
      (c) =>
        c.path === "refunds" && c.params["payment_intent"] === booking.stripe_payment_intent_id,
    );
  expect(await cancel()).toBe("threw This appointment is checked out. Void its sale first.");
  expect(refunds()).toEqual([]);

  await page.goto("/owner");
  await page.getByRole("button", { name: "Skip tour" }).click();
  await page.getByRole("tab", { name: "Sales" }).click();
  await page.getByRole("button", { name: "Void", exact: true }).click();
  await page.getByRole("button", { name: "Void sale" }).click();
  await expect(page.getByText("Sale voided.")).toBeVisible();
  await expect(page.getByTestId("received")).toHaveText("$0.00");

  expect(await cancel()).toMatch(/^returned/);
  expect(refunds()).toHaveLength(1);
});

test("a refund can include the online deposit, which then can't go back twice", async ({
  page,
}) => {
  const shop = await createShopOnTrial();
  const booking = await todaysBooking(shop);
  await signIn(page, shop.owner.email);
  expect(await sell(page, ticket(shop, booking.id))).toMatch(/^returned/);

  await page.goto("/owner");
  await page.getByRole("button", { name: "Skip tour" }).click();
  await page.getByRole("tab", { name: "Sales" }).click();
  await page.getByRole("button", { name: "Refund", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Refund" });
  await expect(dialog.getByText(/\$12\.50 of this sale was paid online/)).toBeVisible();
  await dialog.getByLabel(/Test Cut/).check();
  await dialog.getByRole("button", { name: "Refund $40.00" }).click();
  await expect(page.getByText("Refund saved.")).toBeVisible();

  await expect(page.getByTestId("expected-cash")).toHaveText("-$12.50");
  await expect(page.getByRole("button", { name: "Refund", exact: true })).toHaveCount(0);
  expect(
    await callServerFn(page, "/src/lib/provider.functions.ts", "setBookingStatus", {
      bookingId: booking.id,
      status: "cancelled",
    }),
  ).toBe("threw This appointment is checked out. Void its sale first.");
  expect(
    stripeCalls(
      (c) =>
        c.path === "refunds" && c.params["payment_intent"] === booking.stripe_payment_intent_id,
    ),
  ).toEqual([]);
});
