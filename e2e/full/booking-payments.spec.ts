import type { Page } from "@playwright/test";

import { DEFAULT_TIME_ZONE, toShopDate } from "../../src/lib/booking-time";
import {
  accessToken,
  addBooking,
  admin,
  bookingById,
  createShopOnTrial,
  createUser,
  expect,
} from "./helpers";
import { fillSignIn, sendBookingPaidEvent, stripeCalls, test, type TestShop } from "./helpers";

const HOUR_MS = 60 * 60 * 1000;
const hoursFromNow = (hours: number) => new Date(Date.now() + hours * HOUR_MS);

function unpaid(shop: TestShop) {
  return {
    payment_status: "awaiting_payment",
    amount_due_cents: 4000,
    payment_environment: "sandbox",
    stripe_checkout_session_id: `cs_${shop.slug}`,
    hold_expires_at: hoursFromNow(0.5).toISOString(),
  };
}

function paid(shop: TestShop) {
  return {
    status: "confirmed" as const,
    payment_status: "paid",
    amount_due_cents: 4000,
    amount_paid_cents: 4000,
    payment_environment: "sandbox",
    stripe_checkout_session_id: `cs_${shop.slug}`,
    stripe_payment_intent_id: `pi_${shop.slug}`,
  };
}

function refundsOf(paymentIntent: string) {
  return stripeCalls((c) => c.path === "refunds" && c.params["payment_intent"] === paymentIntent);
}

const fullRefund = (paymentIntent: string) => ({
  payment_intent: paymentIntent,
  amount: "4000",
  reverse_transfer: "true",
});

async function signInAt(page: Page, path: string, email: string) {
  await page.goto(`/auth?next=${path}`);
  await fillSignIn(page, email);
  await expect(page).toHaveURL(path);
}

test("paying after someone else got the time refunds the customer in full", async ({ page }) => {
  const shop = await createShopOnTrial({ prepay: "full" });
  const [late, quick] = await Promise.all([createUser("late"), createUser("quick")]);
  const startsAt = hoursFromNow(72);
  const lateBooking = await addBooking(shop, late.id, startsAt, {
    ...unpaid(shop),
    hold_expires_at: hoursFromNow(-0.1).toISOString(),
  });
  const quickBooking = await addBooking(shop, quick.id, startsAt, { status: "confirmed" });

  await sendBookingPaidEvent(lateBooking);

  expect(refundsOf(`pi_${lateBooking.id}`).map((c) => c.params)).toEqual([
    fullRefund(`pi_${lateBooking.id}`),
  ]);
  expect(await bookingById(lateBooking.id)).toMatchObject({
    status: "cancelled",
    payment_status: "refunded",
    amount_paid_cents: 4000,
    refunded_cents: 4000,
    paid_at: expect.any(String),
    refunded_at: expect.any(String),
  });
  expect(await bookingById(quickBooking.id)).toMatchObject({ status: "confirmed" });

  await signInAt(page, "/account", late.email);
  await page.getByRole("button", { name: "past (1)" }).click();
  await expect(page.getByText("Refunded $40.00")).toBeVisible();
  await expect(page.getByText(/Your payment came in after this time was released/)).toBeVisible();
});

test("paying for a booking that was already cancelled refunds it", async () => {
  const shop = await createShopOnTrial({ prepay: "full" });
  const customer = await createUser("customer");
  const booking = await addBooking(shop, customer.id, hoursFromNow(72), {
    ...unpaid(shop),
    status: "cancelled",
  });

  await sendBookingPaidEvent(booking);

  expect(refundsOf(`pi_${booking.id}`)).toHaveLength(1);
  expect(await bookingById(booking.id)).toMatchObject({
    status: "cancelled",
    payment_status: "refunded",
  });
});

test("a second paid event never refunds or revives a booking already refunded", async () => {
  const shop = await createShopOnTrial({ prepay: "full" });
  const customer = await createUser("customer");
  const booking = await addBooking(shop, customer.id, hoursFromNow(72), {
    ...paid(shop),
    status: "cancelled",
    payment_status: "partially_refunded",
    refunded_cents: 2000,
  });

  await sendBookingPaidEvent(booking);

  expect(refundsOf(`pi_${booking.id}`)).toEqual([]);
  expect(await bookingById(booking.id)).toMatchObject({
    status: "cancelled",
    payment_status: "partially_refunded",
    refunded_cents: 2000,
  });
});

test("cancelling an unpaid booking closes its checkout page", async ({ page }) => {
  const shop = await createShopOnTrial({ prepay: "full" });
  const customer = await createUser("customer");
  const booking = await addBooking(shop, customer.id, hoursFromNow(72), unpaid(shop));

  await signInAt(page, "/account", customer.email);
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.getByRole("button", { name: "Cancel appointment" }).click();
  await expect(page.getByText(/Appointment cancelled/)).toBeVisible();

  expect((await bookingById(booking.id)).status).toBe("cancelled");
  const path = `checkout/sessions/${booking.stripe_checkout_session_id}/expire`;
  expect(stripeCalls((c) => c.path === path)).toHaveLength(1);
});

test("a late customer cancellation keeps the shop's fee", async ({ page }) => {
  const shop = await createShopOnTrial({ prepay: "full" });
  const customer = await createUser("customer");
  const booking = await addBooking(shop, customer.id, hoursFromNow(2), paid(shop));

  await signInAt(page, "/account", customer.email);
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.getByRole("button", { name: "Cancel appointment" }).click();
  await expect(page.getByText("Appointment cancelled. $20.00 refunded.")).toBeVisible();

  expect(await bookingById(booking.id)).toMatchObject({
    payment_status: "partially_refunded",
    refunded_cents: 2000,
    refunded_at: expect.any(String),
  });
});

test("a customer can't cancel for a refund once the appointment has started", async ({ page }) => {
  const shop = await createShopOnTrial({ prepay: "full" });
  const customer = await createUser("customer");
  const booking = await addBooking(shop, customer.id, hoursFromNow(2), paid(shop));

  await signInAt(page, "/account", customer.email);
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await admin
    .from("bookings")
    .update({ starts_at: hoursFromNow(-1).toISOString() })
    .eq("id", booking.id);
  await page.getByRole("button", { name: "Cancel appointment" }).click();
  await expect(page.getByText("This appointment can no longer be cancelled")).toBeVisible();

  expect(refundsOf(booking.stripe_payment_intent_id!)).toEqual([]);
  expect((await bookingById(booking.id)).status).toBe("confirmed");
});

test("when the shop cancels, the customer is refunded in full, even at short notice", async ({
  page,
}) => {
  const shop = await createShopOnTrial({ prepay: "full" });
  const customer = await createUser("customer");
  const startsAt = hoursFromNow(2);
  const booking = await addBooking(shop, customer.id, startsAt, paid(shop));

  await signInAt(page, "/provider", shop.owner.email);
  await page.locator('input[type="date"]').fill(toShopDate(startsAt, DEFAULT_TIME_ZONE));
  await expect(page.getByText("Paid $40.00")).toBeVisible();
  await page.getByRole("button", { name: "Mark cancelled" }).click();
  expect((await bookingById(booking.id)).status).toBe("confirmed");
  await page.getByRole("button", { name: "Cancel and refund $40.00" }).click();
  await expect(page.getByText("Appointment cancelled. $40.00 refunded.")).toBeVisible();

  const refunds = refundsOf(booking.stripe_payment_intent_id!);
  expect(refunds.map((c) => c.params)).toEqual([fullRefund(booking.stripe_payment_intent_id!)]);
  expect(refunds[0]!.idempotencyKey).toBe(`booking-refund-${booking.id}`);
  expect(await bookingById(booking.id)).toMatchObject({
    status: "cancelled",
    payment_status: "refunded",
    refunded_cents: 4000,
  });
  // Refunded, so it can't be switched back on for free.
  await expect(page.getByRole("button", { name: /^Mark / })).toHaveCount(0);
});

test("a customer can't use the shop's controls to avoid the late fee", async ({ page }) => {
  const shop = await createShopOnTrial({ prepay: "full" });
  const customer = await createUser("customer");
  const startsAt = hoursFromNow(2);
  const booking = await addBooking(shop, customer.id, startsAt, paid(shop));
  const customerToken = await accessToken(customer.email);

  // The owner's own request, sent with the customer's sign-in.
  await signInAt(page, "/provider", shop.owner.email);
  await page.locator('input[type="date"]').fill(toShopDate(startsAt, DEFAULT_TIME_ZONE));
  await page.getByRole("button", { name: "Mark cancelled" }).click();
  await page.route("**/_serverFn/**", (route) =>
    route.fallback({
      headers: { ...route.request().headers(), authorization: `Bearer ${customerToken}` },
    }),
  );
  await page.getByRole("button", { name: "Cancel and refund $40.00" }).click();
  await expect(page.getByText("Only the shop can change this appointment")).toBeVisible();

  expect(refundsOf(booking.stripe_payment_intent_id!)).toEqual([]);
  expect((await bookingById(booking.id)).status).toBe("confirmed");
});
