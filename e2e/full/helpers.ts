import { execFileSync } from "node:child_process";
import { createHmac, randomUUID } from "node:crypto";
import { appendFileSync, readFileSync } from "node:fs";

import { test as base, expect, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

import type { Database } from "../../src/integrations/supabase/types";

const PASSWORD = "test-password-123";
const SECONDS_PER_DAY = 24 * 60 * 60;

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set; run these tests with playwright.full.config.ts`);
  return value;
}

/** Full-access client for arranging and checking data. Local test database only. */
export const admin = createClient<Database>(
  requiredEnv("SUPABASE_URL"),
  requiredEnv("SUPABASE_SERVICE_ROLE_KEY"),
  { auth: { persistSession: false, autoRefreshToken: false } },
);

/** Stands in for Stripe's browser script: asks the app for a session, then shows nothing. */
const FAKE_STRIPE_JS = `window.Stripe = () => {
  const unused = () => {};
  return {
    elements: unused, createToken: unused, createPaymentMethod: unused,
    confirmCardPayment: unused, registerAppInfo: unused, _registerWrapper: unused,
    createEmbeddedCheckoutPage: async ({ fetchClientSecret }) => {
      await fetchClientSecret();
      return { mount: unused, unmount: unused, destroy: unused };
    },
  };
};`;

/** Browser pages that cannot reach anything beyond this machine. */
export const test = base.extend({
  context: async ({ context }, provide) => {
    await context.route(
      (url) => url.hostname !== "127.0.0.1",
      (route) =>
        new URL(route.request().url()).hostname === "js.stripe.com"
          ? route.fulfill({ contentType: "text/javascript", body: FAKE_STRIPE_JS })
          : route.abort(),
    );
    await provide(context);
  },
});
export { expect };

/** Supabase returns errors instead of throwing; a test should stop on one. */
function dataOrThrow<T>(result: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (result.error) throw new Error(result.error.message);
  if (result.data === null || result.data === undefined) throw new Error("No row returned");
  return result.data;
}

export function uniqueEmail(role: string): string {
  return `${role}-${randomUUID().slice(0, 8)}@example.com`;
}

export async function createUser(role: string): Promise<{ id: string; email: string }> {
  const email = uniqueEmail(role);
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: PASSWORD,
    email_confirm: true,
  });
  if (error) throw error;
  return { id: data.user.id, email };
}

/** What a signed-in browser sends with its requests. */
export async function accessToken(email: string): Promise<string> {
  const client = createClient(
    requiredEnv("SUPABASE_URL"),
    requiredEnv("SUPABASE_PUBLISHABLE_KEY"),
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const { data, error } = await client.auth.signInWithPassword({ email, password: PASSWORD });
  if (error) throw error;
  return data.session.access_token;
}

export type TestShop = {
  id: string;
  slug: string;
  name: string;
  owner: { id: string; email: string };
  subscriptionId: string;
};

/** A shop on a free trial with one $40 service and one provider. */
export async function createShopOnTrial(
  options: { prepay?: "off" | "full"; timeZone?: string; feeAccepted?: boolean } = {},
): Promise<TestShop> {
  const owner = await createUser("owner");
  const suffix = randomUUID().slice(0, 8);
  const name = `Test Shop ${suffix}`;
  const prepay = options.prepay ?? "off";

  dataOrThrow(
    await admin.from("user_roles").insert({ user_id: owner.id, role: "owner" }).select("id"),
  );
  const shop = dataOrThrow(
    await admin
      .from("shops")
      .insert({
        owner_id: owner.id,
        slug: `test-${suffix}`,
        name,
        prepay_mode: prepay,
        timezone: options.timeZone,
      })
      .select("id, slug")
      .single(),
  );
  dataOrThrow(
    await admin
      .from("services")
      .insert({ shop_id: shop.id, name: "Test Cut", duration_minutes: 30, price_cents: 4000 })
      .select("id"),
  );
  dataOrThrow(
    await admin
      .from("providers")
      .insert({ shop_id: shop.id, user_id: owner.id, display_name: "Test Provider" })
      .select("id"),
  );
  if (prepay !== "off") {
    dataOrThrow(
      await admin
        .from("shop_payout_accounts")
        .insert({
          shop_id: shop.id,
          environment: "sandbox",
          stripe_account_id: `acct_${suffix}`,
          charges_enabled: true,
        })
        .select("id"),
    );
  }

  const subscriptionId = `sub_${suffix}`;
  await sendSubscriptionEvent({ shopId: shop.id, subscriptionId });
  const testShop = { id: shop.id, slug: shop.slug, name, owner, subscriptionId };
  if (prepay !== "off" && options.feeAccepted !== false) await acceptProcessingFee(testShop);
  return testShop;
}

/** Records the owner's acceptance; without it the app takes no online payment (R29). */
export async function acceptProcessingFee(shop: TestShop, basisPoints = 290) {
  dataOrThrow(
    await admin
      .from("processing_fee_acceptances")
      .insert({
        shop_id: shop.id,
        accepted_by: shop.owner.id,
        rate_basis_points: basisPoints,
        fixed_cents: 30,
      })
      .select("id"),
  );
}

/** The box an owner ticks before the card form appears. */
export const termsBox = (page: Page) =>
  page.getByRole("checkbox", { name: /I agree to the Terms of Service and Cancellation Policy/ });

export const autoRenewSwitch = (page: Page) => page.getByRole("switch", { name: "Auto-renew" });

/** Calls one server function from the signed-in page and says how it ended. */
export async function callServerFn(page: Page, path: string, name: string, data: unknown) {
  return page.evaluate(
    async ({ path, name, data }) => {
      type ServerFn = (input: { data: unknown }) => Promise<unknown>;
      const module = (await import(/* @vite-ignore */ path)) as Record<string, ServerFn>;
      try {
        return `returned ${JSON.stringify(await module[name]({ data }))}`;
      } catch (thrown) {
        return `threw ${thrown instanceof Error ? thrown.message : String(thrown)}`;
      }
    },
    { path, name, data },
  );
}

type BookingInsert = Database["public"]["Tables"]["bookings"]["Insert"];

/** Puts a booking straight into the database, for journeys that start once one exists. */
export async function addBooking(
  shop: TestShop,
  customerId: string,
  startsAt: Date,
  details: Partial<BookingInsert> = {},
) {
  const service = dataOrThrow(
    await admin.from("services").select("id").eq("shop_id", shop.id).single(),
  );
  const provider = dataOrThrow(
    await admin.from("providers").select("id").eq("shop_id", shop.id).single(),
  );
  return dataOrThrow(
    await admin
      .from("bookings")
      .insert({
        shop_id: shop.id,
        service_id: service.id,
        provider_id: provider.id,
        customer_id: customerId,
        customer_name: "Casey Customer",
        starts_at: startsAt.toISOString(),
        ends_at: new Date(startsAt.getTime() + 30 * 60 * 1000).toISOString(),
        price_cents: 4000,
        ...details,
      })
      .select("*")
      .single(),
  );
}

/** Nobody can change a saved sale, not even the server, so this goes to the test database itself. */
export function moveSale(id: string, madeAt: Date) {
  const sql = `UPDATE public.sales SET created_at = '${madeAt.toISOString()}' WHERE id = '${id}'`;
  const psql = ["psql", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-c", sql];
  const output = execFileSync("docker", ["exec", "supabase_db_wonder-wardrobe-e2e", ...psql], {
    encoding: "utf8",
  });
  if (!output.includes("UPDATE 1")) throw new Error(`Sale ${id} was not moved: ${output}`);
}

export async function bookingById(id: string) {
  return dataOrThrow(await admin.from("bookings").select("*").eq("id", id).single());
}

export async function fillSignIn(page: Page, email: string) {
  await page.getByPlaceholder("you@example.com").fill(email);
  await page.getByPlaceholder("••••••••").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

export async function fillSignUp(page: Page, email: string, fullName: string) {
  await page.getByRole("button", { name: "Create an account" }).click();
  await page.getByPlaceholder("Your name").fill(fullName);
  await page.getByPlaceholder("you@example.com").fill(email);
  await page.getByPlaceholder("••••••••").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
}

/** Sends the app a signed event, exactly as Stripe would. */
export async function sendStripeEvent(type: string, object: Record<string, unknown>, id?: string) {
  const response = await postStripeEvent(type, object, id);
  expect(await response.json()).toEqual({ received: true });
}

export async function postStripeEvent(
  type: string,
  object: Record<string, unknown>,
  id = `evt_${randomUUID()}`,
): Promise<Response> {
  const timestamp = Math.floor(Date.now() / 1000);
  const body = JSON.stringify({
    id,
    type,
    created: timestamp,
    data: { object },
  });
  const signature = createHmac("sha256", requiredEnv("PAYMENTS_SANDBOX_WEBHOOK_SECRET"))
    .update(`${timestamp}.${body}`)
    .digest("hex");
  return fetch(`${requiredEnv("APP_URL")}/api/public/payments/webhook?env=sandbox`, {
    method: "POST",
    body,
    headers: { "stripe-signature": `t=${timestamp},v1=${signature}` },
  });
}

export async function sendSubscriptionEvent(options: {
  shopId: string;
  subscriptionId: string;
  cancelAtPeriodEnd?: boolean;
  status?: "trialing" | "active";
  price?: "analytics_monthly" | "analytics_yearly";
  /** Left out unless a test is about it, so other tests' plans aren't corrected. */
  barbers?: number;
}) {
  const now = Math.floor(Date.now() / 1000);
  const trialEnd = now + 30 * SECONDS_PER_DAY;
  await sendStripeEvent("customer.subscription.updated", {
    id: options.subscriptionId,
    customer: `cus_${options.shopId}`,
    status: options.status ?? "trialing",
    cancel_at_period_end: options.cancelAtPeriodEnd ?? false,
    trial_start: now,
    trial_end: trialEnd,
    metadata: { shop_id: options.shopId },
    items: {
      data: [
        {
          price: { lookup_key: options.price ?? "analytics_monthly" },
          current_period_end: trialEnd,
          quantity: options.barbers,
        },
      ],
    },
  });
}

export async function sendBookingPaidEvent(booking: {
  id: string;
  shop_id: string;
  stripe_checkout_session_id: string | null;
  amount_due_cents: number | null;
}) {
  await sendStripeEvent("checkout.session.completed", {
    id: booking.stripe_checkout_session_id,
    mode: "payment",
    payment_status: "paid",
    currency: "usd",
    amount_total: booking.amount_due_cents,
    payment_intent: `pi_${booking.id}`,
    metadata: { booking_id: booking.id, shop_id: booking.shop_id },
  });
}

type StripeCall = {
  method: string;
  path: string;
  params: Record<string, string>;
  idempotencyKey: string | null;
};

/** What the app asked Stripe to do to one object, oldest first. */
export function stripeCalls(matches: (call: StripeCall) => boolean): StripeCall[] {
  return readFileSync(requiredEnv("E2E_STRIPE_LOG"), "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line) as StripeCall)
    .filter(matches);
}

/** Every request for an analytics briefing that mentions the text, oldest first. */
export function briefingRequests(mentioning: string): string[] {
  return readFileSync(requiredEnv("E2E_AI_LOG"), "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line) as string)
    .filter((sent) => sent.includes(mentioning));
}

/** Makes the app's own request go wrong for one shop or owner (see fake-stripe.mjs). */
export function injectFault(
  name:
    | "payout-lookup-fails"
    | "owner-has-no-email"
    | "plan-lookup-fails"
    | "plan-status-fails"
    // Stripe can't be reached about this plan (by subscription id), until it can again.
    | "plan-unreachable"
    | "plan-reachable-again"
    // Stripe says this plan (by subscription id) is still on its free trial.
    | "plan-on-trial"
    // As on a database that doesn't have the table yet.
    | "contacts-lookup-fails"
    // The client has paid on their phone (by phone payment id).
    | "phone-paid"
    // Stripe can't be asked about this phone payment's page.
    | "phone-page-unreachable"
    // Stripe refuses to refund this payment (by payment id), until it doesn't.
    | "refund-fails"
    | "refund-works-again"
    // Stripe takes the first refund of this payment, then marks it failed.
    | "refund-ends-failed"
    // The owner paid, but Stripe's message hasn't reached the app.
    | "plan-paid-in-stripe",
  id: string,
) {
  appendFileSync(requiredEnv("E2E_FAULTS"), `${name} ${id}\n`);
}

export async function loginExists(userId: string): Promise<boolean> {
  const { data } = await admin.auth.admin.getUserById(userId);
  return data.user !== null;
}

/** Runs a scheduled job the way the hosted scheduler does. */
export async function runJob(name: string) {
  const response = await fetch(`${requiredEnv("APP_URL")}/api/public/jobs/${name}`, {
    method: "POST",
    headers: { authorization: `Bearer ${requiredEnv("JOB_SECRET")}` },
  });
  expect(response.status).toBe(200);
}
