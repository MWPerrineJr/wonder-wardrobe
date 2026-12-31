import { randomUUID } from "node:crypto";

import type { Browser, Page } from "@playwright/test";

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
  postStripeEvent,
  sendStripeEvent,
  stripeCalls,
  test,
  type TestShop,
} from "./helpers";

const PHONE = "/src/lib/phone-payments.functions.ts";
const CHECKOUT = "/src/lib/checkout.functions.ts";
const TOTALS = "/src/lib/daily-totals.functions.ts";
const PROVIDER = "/src/lib/provider.functions.ts";

/** Payouts connected and the fee accepted, but clients book without paying online. */
async function createPhoneShop(): Promise<TestShop> {
  const shop = await createShopOnTrial({ prepay: "full" });
  const { error } = await admin.from("shops").update({ prepay_mode: "off" }).eq("id", shop.id);
  if (error) throw error;
  return shop;
}

async function signIn(page: Page, email: string) {
  await page.goto("/account");
  await fillSignIn(page, email);
  await expect(page.getByRole("button", { name: "Delete my account" })).toBeVisible();
}

async function openSales(page: Page, shop: TestShop) {
  await signIn(page, shop.owner.email);
  await page.goto("/owner");
  await page.getByRole("button", { name: "Skip tour" }).click();
  await page.getByRole("tab", { name: "Sales", exact: true }).click();
}

/** Opens a new sale with a $45.00 product on it. */
async function startSale(page: Page) {
  await page.getByRole("button", { name: "New sale" }).click();
  const dialog = page.getByRole("dialog", { name: "New sale" });
  await dialog.getByLabel("Product name").fill("Beard kit");
  await dialog.getByLabel("Product price").fill("45");
  await dialog.getByRole("button", { name: "Add product" }).click();
  return dialog;
}

async function showCode(page: Page) {
  const dialog = await startSale(page);
  await dialog.getByRole("button", { name: "Pay by phone" }).click();
  await dialog.getByRole("button", { name: "Show code: $45.00" }).click();
  await expect(page.getByRole("img", { name: "Code to pay $45.00" })).toBeVisible();
  return page.getByRole("dialog", { name: "New sale" });
}

function ticket(shop: TestShop, changes: Record<string, unknown> = {}) {
  return {
    shopId: shop.id,
    bookingId: null,
    requestId: randomUUID(),
    lines: [
      { type: "product", name: "Beard kit", unitPriceCents: 4500, quantity: 1, providerId: null },
    ],
    discountCents: 0,
    tipProviderId: null,
    expectedDueCents: 4500,
    ...changes,
  };
}

const start = (page: Page, input: unknown) => callServerFn(page, PHONE, "startPhonePayment", input);
const cancel = (page: Page, shop: TestShop, paymentId: string) =>
  callServerFn(page, PHONE, "cancelPhonePayment", { shopId: shop.id, paymentId });
const check = (page: Page, shop: TestShop, paymentId: string) =>
  callServerFn(page, PHONE, "checkPhonePayment", { shopId: shop.id, paymentId });
const openPage = (page: Page, token: string, tipCents: number) =>
  callServerFn(page, PHONE, "openPhonePaymentPage", { token, tipCents });

async function paymentsOf(shop: TestShop) {
  const { data, error } = await admin
    .from("phone_payments")
    .select("*")
    .eq("shop_id", shop.id)
    .order("created_at");
  if (error) throw error;
  return data;
}

async function onlyPayment(shop: TestShop) {
  const payments = await paymentsOf(shop);
  expect(payments).toHaveLength(1);
  return payments[0]!;
}

async function salesOf(shop: TestShop) {
  const { data, error } = await admin
    .from("sales")
    .select("id, kind, due_cents, tip_cents, payments:sale_payments(method, amount_cents)")
    .eq("shop_id", shop.id)
    .order("created_at");
  if (error) throw error;
  return data;
}

/** Someone else's phone: signed out, and nothing of the owner's on it. */
async function clientPhone(browser: Browser) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  return context.newPage();
}

/** Again until it takes: the page can be seen a moment before it answers. */
async function chooseTip(phone: Page, name: string | RegExp) {
  const choice = phone.getByRole("button", { name });
  await expect(async () => {
    await choice.click();
    await expect(choice).toHaveAttribute("aria-pressed", "true", { timeout: 500 });
  }).toPass();
}

type Payment = Awaited<ReturnType<typeof onlyPayment>>;

function paidEvent(payment: Payment, changes: Record<string, unknown> = {}) {
  return {
    id: payment.processor_checkout_id,
    mode: "payment",
    payment_status: "paid",
    currency: "usd",
    amount_total: payment.amount_cents + payment.tip_cents,
    payment_intent: `pi_${payment.processor_checkout_id}`,
    metadata: { phone_payment_id: payment.id, shop_id: payment.shop_id },
    ...changes,
  };
}

const refundsSent = (payment: Payment) =>
  stripeCalls(
    (c) =>
      c.method === "POST" &&
      c.path === "refunds" &&
      c.params["payment_intent"] === `pi_${payment.processor_checkout_id}`,
  );

/** Signs the owner in, starts a payment and opens its page, ready for the client to pay. */
async function openTicket(page: Page, shop: TestShop, changes: Record<string, unknown> = {}) {
  expect(await start(page, ticket(shop, changes))).toMatch(/^returned/);
  const waiting = (await paymentsOf(shop)).at(-1)!;
  expect(await openPage(page, waiting.token, 900)).toMatch(/^returned/);
  return (await paymentsOf(shop)).at(-1)!;
}

/** A sale the client paid by phone: $45.00 and a $9.00 tip. */
async function paidTicket(page: Page, shop: TestShop) {
  const payment = await openTicket(page, shop);
  injectFault("phone-paid", payment.id);
  expect(await check(page, shop, payment.id)).toContain('"status":"paid"');
  return (await paymentsOf(shop)).at(-1)!;
}

test("a client scans the code, adds a tip and pays, and the owner sees it by itself", async ({
  page,
  browser,
}) => {
  const shop = await createPhoneShop();
  await openSales(page, shop);
  const dialog = await showCode(page);
  await expect(dialog.getByText("Waiting for payment…")).toBeVisible();
  // The ticket can't change while someone pays for it.
  await expect(dialog.getByLabel("Discount ($)")).toHaveCount(0);
  const link = await dialog
    .getByRole("link", { name: "Open the payment page" })
    .getAttribute("href");

  const phone = await clientPhone(browser);
  await phone.goto(link!);
  await expect(phone.getByRole("heading", { name: shop.name })).toBeVisible();
  await expect(phone.getByText("Beard kit")).toBeVisible();
  const pay = phone.getByRole("button", { name: /^Pay/ });
  await expect(pay).toBeDisabled();
  await expect(phone.getByRole("button", { pressed: true })).toHaveCount(0);
  await chooseTip(phone, /20%/);
  await phone.getByRole("button", { name: "Pay $54.00" }).click();
  await expect(phone.getByText("Confirming your payment…")).toBeVisible();

  const payment = await onlyPayment(shop);
  const [opened] = stripeCalls(
    (c) => c.path === "checkout/sessions" && c.params["metadata[phone_payment_id]"] === payment.id,
  );
  // 2.9% of $54.00 is $1.57, rounded up, and 30 cents.
  expect(opened!.params).toMatchObject({
    "payment_intent_data[application_fee_amount]": "187",
    "payment_method_types[0]": "card",
    "line_items[0][price_data][unit_amount]": "4500",
    "line_items[1][price_data][unit_amount]": "900",
  });
  expect(opened!.params["payment_intent_data[transfer_data][destination]"]).toMatch(/^acct_/);

  // Stripe's message never comes: the owner's screen asks by itself.
  injectFault("phone-paid", payment.id);
  await expect(dialog.getByText("Paid: $54.00, with a $9.00 tip")).toBeVisible();
  await expect(phone.getByText(/Paid: \$54\.00/)).toBeVisible();
  await dialog.getByRole("button", { name: "Done" }).click();

  expect(await salesOf(shop)).toMatchObject([
    { due_cents: 5400, tip_cents: 900, payments: [{ method: "phone", amount_cents: 5400 }] },
  ]);
  await expect(page.getByTestId("received")).toHaveText("$54.00");
  const totals = page.locator("section", { has: page.getByTestId("received") });
  await expect(totals.getByText("Pay by phone")).toBeVisible();
  await expect(totals.getByText("$1.87")).toBeVisible();
  await phone.context().close();
});

test("the client's page never shows the client's name, and a wrong link shows nothing", async ({
  page,
  browser,
}) => {
  const shop = await createPhoneShop();
  const customer = await createUser("customer");
  const booking = await addBooking(shop, customer.id, new Date(), { status: "confirmed" });
  await signIn(page, shop.owner.email);
  await start(
    page,
    ticket(shop, {
      bookingId: booking.id,
      lines: [{ type: "booked", providerId: null }],
      expectedDueCents: 4000,
    }),
  );
  const { token } = await onlyPayment(shop);

  const phone = await clientPhone(browser);
  const response = await phone.goto(`/pay/${token}`);
  await expect(phone.getByText("Test Cut")).toBeVisible();
  expect(await response!.text()).not.toContain("Casey");
  expect(await phone.content()).not.toContain("Casey");
  await expect(phone.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex");
  for (const wrong of [randomUUID(), "not-a-link"]) {
    await phone.goto(`/pay/${wrong}`);
    await expect(phone.getByText("This payment link isn't valid.")).toBeVisible();
  }
  await phone.context().close();
});

test("the client's page fits a phone, with long names and every line", async ({
  page,
  browser,
}) => {
  const shop = await createPhoneShop();
  const { error } = await admin
    .from("shops")
    .update({ tax_rate_thousandths: 8250, name: "The Extraordinarily Long Barbershop Name & Co" })
    .eq("id", shop.id);
  if (error) throw error;
  await signIn(page, shop.owner.email);
  const line = { type: "product", unitPriceCents: 123_456, quantity: 2, providerId: null };
  expect(
    await start(
      page,
      ticket(shop, {
        lines: [{ ...line, name: "Averylongproductnamewithoutanyspacesinitatallwhatsoever" }],
        discountCents: 1_000,
        expectedDueCents: 266_200,
      }),
    ),
  ).toMatch(/^returned/);
  const phone = await clientPhone(browser);
  await phone.setViewportSize({ width: 320, height: 640 });
  await phone.goto(`/pay/${(await onlyPayment(shop)).token}`);
  await expect(phone.getByText("$2,662.00").first()).toBeVisible();
  // 20% of $2,459.12: after the discount, before tax.
  await expect(phone.getByRole("button", { name: /20%/ })).toContainText("$491.82");
  const width = await phone.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(320);
  await phone.context().close();
});

test("the client can type a tip, leave none, or change it before paying", async ({
  page,
  browser,
}) => {
  const shop = await createPhoneShop();
  await signIn(page, shop.owner.email);
  await start(page, ticket(shop));
  const { token, id } = await onlyPayment(shop);
  const phone = await clientPhone(browser);
  await phone.goto(`/pay/${token}`);
  await chooseTip(phone, "No tip");
  await expect(phone.getByRole("button", { name: "Pay $45.00" })).toBeEnabled();
  await chooseTip(phone, "Other");
  await expect(phone.getByRole("button", { name: /^Pay/ })).toBeDisabled();
  await phone.getByLabel("Tip ($)").fill("7.50");
  await phone.getByRole("button", { name: "Pay $52.50" }).click();
  await expect(phone.getByText("Confirming your payment…")).toBeVisible();
  const first = (await onlyPayment(shop)).processor_checkout_id!;

  // Back from Stripe's page without paying: the first page is closed before another opens.
  await phone.goto(`/pay/${token}`);
  await chooseTip(phone, "No tip");
  await phone.getByRole("button", { name: "Pay $45.00" }).click();
  await expect(phone.getByText("Confirming your payment…")).toBeVisible();
  expect(stripeCalls((c) => c.path === `checkout/sessions/${first}/expire`)).toHaveLength(1);
  // The closed page's message must not end the wait: the client is on the new one.
  await sendStripeEvent("checkout.session.expired", {
    id: first,
    mode: "payment",
    metadata: { phone_payment_id: id, shop_id: shop.id },
  });
  const payment = await onlyPayment(shop);
  expect(payment).toMatchObject({ status: "waiting", tip_cents: 0, processing_fee_cents: 161 });
  expect(payment.processor_checkout_id).not.toBe(first);
  await phone.context().close();
});

test("Stripe's message saves the sale once, however often and whenever it comes", async ({
  page,
}) => {
  const shop = await createPhoneShop();
  await signIn(page, shop.owner.email);
  const payment = await openTicket(page, shop);
  injectFault("phone-paid", payment.id);
  const event = `evt_${randomUUID()}`;
  await Promise.all([
    sendStripeEvent("checkout.session.completed", paidEvent(payment), event),
    check(page, shop, payment.id),
  ]);
  await postStripeEvent("checkout.session.completed", paidEvent(payment), event);
  await sendStripeEvent("checkout.session.completed", paidEvent(payment));
  expect(await check(page, shop, payment.id)).toContain('"status":"paid"');
  expect(await salesOf(shop)).toHaveLength(1);
  expect(refundsSent(payment)).toEqual([]);
});

test("Stripe's message alone saves the sale, and a wrong amount saves nothing", async ({
  page,
}) => {
  const shop = await createPhoneShop();
  await signIn(page, shop.owner.email);
  const payment = await openTicket(page, shop);
  const wrong = paidEvent(payment, { amount_total: 4500 });
  const answer = await postStripeEvent("checkout.session.completed", wrong);
  expect(await answer.json()).toEqual({ received: true, ignored: true });
  expect((await onlyPayment(shop)).status).toBe("waiting");
  await sendStripeEvent("checkout.session.completed", paidEvent(payment));
  expect((await onlyPayment(shop)).status).toBe("paid");
  expect(await salesOf(shop)).toHaveLength(1);
});

test("cancelling closes the page, and the ticket can be paid another way", async ({ page }) => {
  const shop = await createPhoneShop();
  await openSales(page, shop);
  const dialog = await showCode(page);
  const { token } = await onlyPayment(shop);
  await openPage(page, token, 0);
  const opened = await onlyPayment(shop);
  await dialog.getByRole("button", { name: "Cancel payment" }).click();
  await expect(dialog.getByLabel("Discount ($)")).toBeVisible();
  expect((await onlyPayment(shop)).status).toBe("cancelled");
  expect(
    stripeCalls((c) => c.path === `checkout/sessions/${opened.processor_checkout_id}/expire`),
  ).toHaveLength(1);
  expect(await openPage(page, token, 0)).toContain('"url":null');

  await dialog.getByRole("button", { name: "Cash", exact: true }).click();
  await dialog.getByRole("button", { name: "Finish sale: $45.00" }).click();
  await expect(page.getByText("Sale saved.")).toBeVisible();
  expect(await salesOf(shop)).toHaveLength(1);
});

test("cancelling just as the client pays saves the sale", async ({ page }) => {
  const shop = await createPhoneShop();
  await signIn(page, shop.owner.email);
  const payment = await openTicket(page, shop);
  injectFault("phone-paid", payment.id);
  expect(await cancel(page, shop, payment.id)).toContain('"status":"paid"');
  expect(await salesOf(shop)).toMatchObject([{ due_cents: 5400 }]);
});

test("when Stripe can't be asked, a cancel is refused and the payment keeps waiting", async ({
  page,
}) => {
  const shop = await createPhoneShop();
  await signIn(page, shop.owner.email);
  const payment = await openTicket(page, shop);
  injectFault("phone-page-unreachable", payment.id);
  expect(await cancel(page, shop, payment.id)).toMatch(/^threw/);
  expect((await onlyPayment(shop)).status).toBe("waiting");
});

test("money that can't become a sale goes back in full, with the fee", async ({ page }) => {
  const shop = await createPhoneShop();
  await signIn(page, shop.owner.email);
  const payment = await openTicket(page, shop);
  const { error } = await admin
    .from("phone_payments")
    .update({ status: "cancelled" })
    .eq("id", payment.id);
  if (error) throw error;
  await sendStripeEvent("checkout.session.completed", paidEvent(payment));
  await sendStripeEvent("checkout.session.completed", paidEvent(payment));

  expect(await onlyPayment(shop)).toMatchObject({ status: "refunded", processing_fee_cents: 0 });
  expect(refundsSent(payment).map((c) => c.params)).toEqual([
    expect.objectContaining({
      amount: "5400",
      reverse_transfer: "true",
      refund_application_fee: "true",
    }),
  ]);
  expect(await salesOf(shop)).toEqual([]);
});

test("a wait ends by itself once its page has expired", async ({ page }) => {
  const shop = await createPhoneShop();
  await signIn(page, shop.owner.email);
  expect(await start(page, ticket(shop))).toMatch(/^returned/);
  const payment = await onlyPayment(shop);
  expect(await check(page, shop, payment.id)).toContain('"status":"waiting"');
  await admin
    .from("phone_payments")
    .update({ expires_at: new Date(Date.now() - 1000).toISOString() })
    .eq("id", payment.id);
  expect(await openPage(page, payment.token, 0)).toContain('"url":null');
  expect(await check(page, shop, payment.id)).toContain('"status":"cancelled"');
});

test("a ticket has one way to pay at a time", async ({ page }) => {
  const shop = await createPhoneShop();
  const customer = await createUser("customer");
  const booking = await addBooking(shop, customer.id, new Date(), { status: "confirmed" });
  const booked = {
    bookingId: booking.id,
    lines: [{ type: "booked", providerId: null }],
    expectedDueCents: 4000,
  };
  await signIn(page, shop.owner.email);
  const first = await openTicket(page, shop, booked);
  // Started again on another device: the first code stops working.
  const second = await openTicket(page, shop, booked);
  expect((await paymentsOf(shop)).map((p) => p.status)).toEqual(["cancelled", "waiting"]);
  expect(second.id).not.toBe(first.id);

  // Finished with cash instead: the second code stops working too.
  const { tipProviderId, ...cash } = ticket(shop, booked);
  expect(
    await callServerFn(page, CHECKOUT, "completeSale", {
      ...cash,
      tipProviderId,
      tipCents: 0,
      payments: [{ method: "cash", amountCents: 4000 }],
    }),
  ).toMatch(/^returned/);
  expect((await paymentsOf(shop)).map((p) => p.status)).toEqual(["cancelled", "cancelled"]);
  expect(await start(page, ticket(shop, booked))).toBe(
    "threw This appointment is already checked out.",
  );
});

test("paid by phone and then finished with cash is one sale, not two", async ({ page }) => {
  const shop = await createPhoneShop();
  await signIn(page, shop.owner.email);
  const input = ticket(shop);
  expect(await start(page, input)).toMatch(/^returned/);
  const { token, id } = await onlyPayment(shop);
  await openPage(page, token, 900);
  injectFault("phone-paid", id);
  expect(
    await callServerFn(page, CHECKOUT, "completeSale", {
      ...input,
      tipCents: 0,
      payments: [{ method: "cash", amountCents: 4500 }],
    }),
  ).toBe("threw Your client already paid by phone. Check today's sales.");
  expect(await salesOf(shop)).toMatchObject([{ due_cents: 5400 }]);
});

test("cancelling an appointment ends its phone payment first", async ({ page }) => {
  const shop = await createPhoneShop();
  const customer = await createUser("customer");
  const appointment = () => addBooking(shop, customer.id, new Date(), { status: "confirmed" });
  const booked = (bookingId: string) => ({
    bookingId,
    lines: [{ type: "booked", providerId: null }],
    expectedDueCents: 4000,
  });
  const cancelAppointment = (bookingId: string) =>
    callServerFn(page, PROVIDER, "setBookingStatus", { bookingId, status: "cancelled" });
  await signIn(page, shop.owner.email);

  const unpaid = await appointment();
  await openTicket(page, shop, booked(unpaid.id));
  expect(await cancelAppointment(unpaid.id)).toMatch(/^returned/);
  expect((await paymentsOf(shop)).at(-1)!.status).toBe("cancelled");

  const paid = await appointment();
  const payment = await openTicket(page, shop, booked(paid.id));
  injectFault("phone-paid", payment.id);
  expect(await cancelAppointment(paid.id)).toBe(
    "threw This appointment is checked out. Void its sale first.",
  );
  expect((await bookingById(paid.id)).status).toBe("completed");
});

test("voiding a phone sale sends the money back to the card, once", async ({ page }) => {
  const shop = await createPhoneShop();
  await openSales(page, shop);
  const payment = await paidTicket(page, shop);
  await page.reload();
  await page.getByRole("tab", { name: "Sales", exact: true }).click();
  await page.getByRole("button", { name: "Void", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Void this sale?" });
  await expect(dialog.getByText(/\$54\.00 goes back to your client's card/)).toBeVisible();
  await dialog.getByRole("button", { name: "Void sale" }).click();
  await expect(page.getByText("Sale voided.")).toBeVisible();
  expect(refundsSent(payment).map((c) => c.params)).toEqual([
    expect.objectContaining({ amount: "5400", reverse_transfer: "true" }),
  ]);
  // We keep the processing fee, as with online bookings.
  expect(refundsSent(payment)[0]!.params).not.toHaveProperty("refund_application_fee");
});

test("a part refund goes to the card once, and a failed one can be tried again", async ({
  page,
}) => {
  const shop = await createPhoneShop();
  await openSales(page, shop);
  const payment = await paidTicket(page, shop);
  const paymentId = `pi_${payment.processor_checkout_id}`;
  injectFault("refund-fails", paymentId);
  await page.reload();
  await page.getByRole("tab", { name: "Sales", exact: true }).click();
  await page.getByRole("button", { name: "Refund", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Refund" });
  await dialog.getByLabel(/Tip to refund/).fill("9");
  await expect(dialog.getByLabel("Given back with")).toHaveValue("phone");
  await dialog.getByRole("button", { name: "Refund $9.00" }).click();

  await expect(page.getByText(/The money hasn't gone back to the card yet/)).toBeVisible();
  const alert = page.getByRole("alert").filter({ hasText: "$9.00" });
  await expect(alert).toBeVisible();
  const [refund] = (await salesOf(shop)).filter((sale) => sale.kind === "refund");
  injectFault("refund-works-again", paymentId);
  await alert.getByRole("button", { name: "Try again" }).click();
  await expect(alert).toHaveCount(0);
  const { data: saved } = await admin
    .from("phone_refunds")
    .select("amount_cents, sent_at, processor_refund_id")
    .eq("sale_id", refund!.id);
  expect(saved).toEqual([
    {
      amount_cents: 900,
      sent_at: expect.any(String),
      processor_refund_id: expect.stringMatching(/^re_/),
    },
  ]);

  // Stripe forgets a repeat key after a while, so the refund itself is looked for first.
  await admin
    .from("phone_refunds")
    .update({ sent_at: null, processor_refund_id: null })
    .eq("sale_id", refund!.id);
  const before = refundsSent(payment).length;
  expect(await callServerFn(page, TOTALS, "retryPhoneRefunds", { shopId: shop.id })).toMatch(
    /^returned/,
  );
  expect(refundsSent(payment)).toHaveLength(before);
});

test("a refund Stripe marks as failed stays owed, and trying again sends a new one", async ({
  page,
}) => {
  const shop = await createPhoneShop();
  await signIn(page, shop.owner.email);
  const payment = await paidTicket(page, shop);
  injectFault("refund-ends-failed", `pi_${payment.processor_checkout_id}`);
  const voided = await callServerFn(page, TOTALS, "voidSale", {
    shopId: shop.id,
    saleId: payment.sale_id,
    requestId: randomUUID(),
  });
  expect(voided).toContain("Stripe couldn't refund this payment.");
  const retry = () => callServerFn(page, TOTALS, "retryPhoneRefunds", { shopId: shop.id });
  expect(await retry()).toBe('returned {"refundError":null}');
  expect(refundsSent(payment)).toHaveLength(2);
  await retry();
  expect(refundsSent(payment)).toHaveLength(2);
});

test("an offline shop's owner still sees a refund that failed, and can send it", async ({
  page,
}) => {
  const shop = await createPhoneShop();
  await signIn(page, shop.owner.email);
  const payment = await paidTicket(page, shop);
  const paymentId = `pi_${payment.processor_checkout_id}`;
  injectFault("refund-fails", paymentId);
  await callServerFn(page, TOTALS, "voidSale", {
    shopId: shop.id,
    saleId: payment.sale_id,
    requestId: randomUUID(),
  });
  await admin.from("subscriptions").delete().eq("shop_id", shop.id);

  await page.goto("/owner");
  await expect(page.getByRole("heading", { name: "Your shop is offline" })).toBeVisible();
  await page.getByRole("button", { name: "Skip tour" }).click();
  const alert = page.getByRole("alert").filter({ hasText: "$54.00" });
  await expect(alert).toBeVisible();
  injectFault("refund-works-again", paymentId);
  await alert.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("Sent back to the card.")).toBeVisible();
  await expect(alert).toHaveCount(0);

  const stranger = await createPhoneShop();
  for (const name of ["getPhoneMoneyOwed", "retryPhoneRefunds"]) {
    expect(await callServerFn(page, TOTALS, name, { shopId: stranger.id })).toBe(
      "threw You don't own this shop.",
    );
  }
});

test("only a sale paid by phone can be refunded to the card", async ({ page }) => {
  const shop = await createPhoneShop();
  await signIn(page, shop.owner.email);
  expect(
    await callServerFn(page, CHECKOUT, "completeSale", {
      ...ticket(shop),
      tipCents: 500,
      payments: [{ method: "cash", amountCents: 5000 }],
      expectedDueCents: 5000,
    }),
  ).toMatch(/^returned/);
  const [sale] = await salesOf(shop);
  expect(
    await callServerFn(page, TOTALS, "refundPhoneSale", {
      shopId: shop.id,
      saleId: sale!.id,
      requestId: randomUUID(),
      itemIds: [],
      tipCents: 500,
    }),
  ).toBe("threw Nothing paid by phone is left to refund. Choose another way.");
});

test("pay by phone needs payouts and today's fee, and says so", async ({ page }) => {
  const shop = await createShopOnTrial();
  await openSales(page, shop);
  const dialog = await startSale(page);
  await dialog.getByRole("button", { name: "Cash", exact: true }).click();
  await expect(dialog.getByRole("button", { name: "Pay by phone" })).toHaveCount(0);
  await expect(
    dialog.getByText(/connect payouts and accept the processing fee on the dashboard's Payments/),
  ).toBeVisible();
  expect(await start(page, ticket(shop))).toMatch(/^threw .*accept the processing fee/);

  // Payouts without the fee aren't enough either.
  const unaccepted = await createShopOnTrial({ prepay: "full", feeAccepted: false });
  await page.evaluate(() => localStorage.clear());
  await signIn(page, unaccepted.owner.email);
  expect(await start(page, ticket(unaccepted))).toMatch(/^threw .*accept the processing fee/);
  await acceptProcessingFee(unaccepted);
  expect(await start(page, ticket(unaccepted))).toMatch(/^returned/);
});

test("only the shop's owner can start, watch or cancel a phone payment", async ({ page }) => {
  const shop = await createPhoneShop();
  await signIn(page, shop.owner.email);
  expect(await start(page, ticket(shop, { expectedDueCents: 4400 }))).toContain(
    "threw A price or setting just changed",
  );
  expect(await start(page, ticket(shop))).toMatch(/^returned/);
  const { id } = await onlyPayment(shop);
  const other = await createPhoneShop();
  await page.evaluate(() => localStorage.clear());
  await signIn(page, other.owner.email);
  for (const outcome of [
    await start(page, ticket(shop)),
    await check(page, shop, id),
    await cancel(page, shop, id),
    await callServerFn(page, TOTALS, "retryPhoneRefunds", { shopId: shop.id }),
    await callServerFn(page, TOTALS, "refundPhoneSale", {
      shopId: shop.id,
      saleId: randomUUID(),
      requestId: randomUUID(),
      itemIds: [],
      tipCents: 1,
    }),
  ]) {
    expect(outcome).toContain("You don't own this shop");
  }
  // Their own shop doesn't open another's payment.
  expect(await check(page, other, id)).toContain("threw Payment not found");
  expect((await onlyPayment(shop)).status).toBe("waiting");
});

test("deleting a shop closes a waiting payment page first", async ({ page }) => {
  const shop = await createPhoneShop();
  await signIn(page, shop.owner.email);
  const payment = await openTicket(page, shop);
  expect(
    await callServerFn(page, "/src/lib/owner.functions.ts", "deleteShop", { shopId: shop.id }),
  ).toMatch(/^returned/);
  expect(
    stripeCalls((c) => c.path === `checkout/sessions/${payment.processor_checkout_id}/expire`),
  ).toHaveLength(1);
  expect(await paymentsOf(shop)).toEqual([]);
});
