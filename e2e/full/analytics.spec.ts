import { randomUUID } from "node:crypto";

import type { Locator, Page } from "@playwright/test";

import { addDays, toInstant, toShopDate } from "../../src/lib/booking-time";
import type { ClientSummary } from "../../src/lib/clients";
import type { ShopAnalytics } from "../../src/lib/analytics-types";
import {
  addBooking,
  admin,
  briefingRequests,
  callServerFn,
  createShopOnTrial,
  createUser,
  expect,
  fillSignIn,
  injectFault,
  moveSale,
  runJob,
  test,
} from "./helpers";

/** The dev server puts the function's name in its address, base64 encoded. */
const calls = (url: string, name: string): boolean => {
  const { pathname } = new URL(url);
  if (!pathname.includes("/_serverFn/")) return false;
  const id = pathname.split("/").pop() ?? "";
  return Buffer.from(decodeURIComponent(id), "base64url").toString().includes(name);
};

const SHOP_ZONE = "America/Los_Angeles";
/** More shops than the daily job writes reports for in one run. */
const QUIET_SHOPS = 6;
const DAY_MS = 24 * 60 * 60 * 1000;
/** One more than the database hands over at a time. */
const MANY = 1001;
const REVIEWS = [
  "Lovely cut and an easy booking.",
  "Friendly team, and I was seen on time.",
  "My colour came out exactly as I asked.",
];

test("how full an hour is shows at the hour on the shop's clock", async ({ page }) => {
  const shop = await createShopOnTrial({ timeZone: SHOP_ZONE });
  const customer = await createUser("customer");
  const date = addDays(toShopDate(new Date(), SHOP_ZONE), -2);
  await addBooking(shop, customer.id, toInstant(date, "09:00", SHOP_ZONE), {
    status: "completed",
  });
  const weekday = new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", {
    weekday: "long",
    timeZone: "UTC",
  });

  await page.goto("/auth?next=/owner/analytics");
  await fillSignIn(page, shop.owner.email);
  // Half an hour, out of an hour a day for a weekday that comes 30/7 times.
  await expect(page.getByTitle(`${weekday} at 9 am: 12% full`)).toBeVisible();
  await expect(page.getByTitle(/: [1-9]\d*% full/)).toHaveCount(1);
  await expect(
    page.getByText("It takes 10 appointments to say which hours are empty."),
  ).toBeVisible();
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
  const note = page.getByText("Online and at checkout, with tax and tips.");
  const textColor = await note.evaluate((text) => getComputedStyle(text).color);
  for (const label of ["Kept", "Cancelled or no-show"]) {
    const name = page.getByRole("listitem").getByText(label, { exact: true });
    await expect(name).toHaveCSS("color", textColor);
  }
});

test("a busy shop's numbers include every appointment, invite, rating and client", async ({
  page,
}) => {
  const shop = await createShopOnTrial();
  const regular = await createUser("customer");
  const early = await createUser("customer");
  const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS);
  // The oldest visit of all, and the newest: each is what one of the two lists used to lose.
  await addBooking(shop, early.id, daysAgo(900), { status: "completed" });
  const newest = await addBooking(shop, regular.id, daysAgo(1), { status: "completed" });
  const visits = Array.from({ length: MANY }, (_, i) => {
    const startsAt = daysAgo(300 - i * 0.2);
    return {
      shop_id: shop.id,
      service_id: newest.service_id,
      customer_id: regular.id,
      customer_name: "Casey Customer",
      starts_at: startsAt.toISOString(),
      ends_at: new Date(startsAt.getTime() + 30 * 60 * 1000).toISOString(),
      price_cents: 4000,
      status: "completed" as const,
    };
  });
  const responded_at = daysAgo(1).toISOString();
  const invite = { shop_id: shop.id, customer_email: regular.email, responded_at };
  const saved = await Promise.all([
    admin.from("bookings").insert(visits),
    admin.from("survey_invites").insert(visits.map(() => invite)),
    admin.from("customer_feedback").insert(visits.map(() => ({ shop_id: shop.id, rating: 5 }))),
  ]);
  for (const { error } of saved) expect(error).toBeNull();

  await page.goto("/auth?next=/account");
  await fillSignIn(page, shop.owner.email);
  await expect(page.getByRole("button", { name: "Delete my account" })).toBeVisible();
  const call = async (path: string, name: string, data: object) => {
    const outcome = await callServerFn(page, path, name, { shopId: shop.id, ...data });
    expect(outcome).toMatch(/^returned/);
    return JSON.parse(outcome.slice("returned ".length));
  };
  const analytics: ShopAnalytics = await call(
    "/src/lib/analytics.functions.ts",
    "getShopAnalytics",
    { days: 365 },
  );
  expect(analytics.kpis.appointments.current).toBe(MANY + 1);
  expect(analytics.series.reduce((total, month) => total + month.total, 0)).toBe(MANY + 1);
  expect(analytics.surveys.responses).toBe(MANY);
  expect(analytics.surveys.ratingCounts).toContainEqual({ rating: 5, count: MANY });

  const clients: ClientSummary[] = await call("/src/lib/clients.functions.ts", "listClients", {});
  expect(clients.map((client) => [client.customer_id, client.visits])).toEqual([
    [regular.id, MANY + 1],
    [early.id, 1],
  ]);
});

test("walk-ins, a former provider and cancellations are counted right on the page", async ({
  page,
}) => {
  const shop = await createShopOnTrial();
  const walkIn = (name: string, phone: string, daysAgo: number) =>
    addBooking(shop, shop.owner.id, new Date(Date.now() - daysAgo * DAY_MS), {
      customer_name: name,
      customer_phone: phone,
      source: "walk_in",
      status: "completed",
    });
  await walkIn("Ava Walker", "(210) 555-1001", 5);
  await walkIn("Ava Walker", "+1 210 555 1001", 4);
  await walkIn("Liam Walker", "210-555-1002", 3);
  const customer = await createUser("customer");
  await addBooking(shop, customer.id, new Date(Date.now() - 2 * DAY_MS), { status: "cancelled" });
  const second = await admin
    .from("providers")
    .insert({ shop_id: shop.id, display_name: "Pat Provider", is_active: false });
  expect(second.error).toBeNull();

  await page.goto("/auth?next=/owner/analytics");
  await fillSignIn(page, shop.owner.email);
  // Ava came back and Liam is new. The cancellation is nobody's visit.
  await expect(
    page.getByText("Of 2 clients in these 30 days, 1 was new and 1 had visited before."),
  ).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Ava Walker" })).toContainText(
    "2 visits",
  );
  // Three completed appointments of $40: the cancelled one doesn't lower the average.
  const service = page.getByRole("row").filter({ hasText: "$120" }).first();
  await expect(service.getByRole("cell").nth(2)).toHaveText("3");
  await expect(service.getByRole("cell").nth(3)).toHaveText("$40");
  // Thirty days of 9:00 to 18:00 for the one barber: a former one adds no hours.
  await expect(page.getByText("2h booked of ~270h open", { exact: false })).toBeVisible();
});

test("the Clients tab shows every visit of a walk-in, however the number was typed", async ({
  page,
}) => {
  const shop = await createShopOnTrial();
  for (const [phone, daysAgo] of [
    ["(210) 555-1001", 5],
    ["+1 210 555 1001", 4],
  ] as const) {
    await addBooking(shop, shop.owner.id, new Date(Date.now() - daysAgo * DAY_MS), {
      customer_name: "Ava Walker",
      customer_phone: phone,
      source: "walk_in",
      status: "completed",
    });
  }
  await page.goto("/auth?next=/owner");
  await fillSignIn(page, shop.owner.email);
  await page.getByRole("button", { name: "Skip tour" }).click();
  await page.getByRole("tab", { name: "Clients" }).click();
  const row = page.getByRole("row").filter({ hasText: "Ava Walker" });
  await expect(row).toHaveCount(1);
  await row.getByText("Ava Walker").click();
  await expect(page.getByRole("dialog").getByText("$40", { exact: false })).toHaveCount(2);
});

test("sales by service and provider are what the tickets charged, each counted once", async ({
  page,
}) => {
  const shop = await createShopOnTrial();
  const customer = await createUser("customer");
  const visit = (daysAgo: number, status: "completed" | "confirmed" = "confirmed") =>
    addBooking(shop, customer.id, new Date(Date.now() - daysAgo * DAY_MS), { status });
  await visit(5, "completed");
  const discounted = await visit(4);
  const voided = await visit(3);
  // The appointment is outside the 30 days, but its sale is made today.
  const old = await visit(45);
  const provider = await admin.from("providers").select("id").eq("shop_id", shop.id).single();
  if (provider.error) throw provider.error;
  const providerId = provider.data.id;

  await page.goto("/auth?next=/account");
  await fillSignIn(page, shop.owner.email);
  await expect(page.getByRole("button", { name: "Delete my account" })).toBeVisible();
  const call = async (file: string, name: string, data: object) => {
    const outcome = await callServerFn(page, `/src/lib/${file}.functions.ts`, name, {
      shopId: shop.id,
      requestId: randomUUID(),
      ...data,
    });
    expect(outcome).toMatch(/^returned/);
    return JSON.parse(outcome.slice("returned ".length));
  };
  const checkOut = async (bookingId: string, extra: object[], discountCents: number, due: number) =>
    call("checkout", "completeSale", {
      bookingId,
      lines: [{ type: "booked", providerId }, ...extra],
      discountCents,
      tipCents: 500,
      tipProviderId: providerId,
      payments: [{ method: "cash", amountCents: due + 500 }],
      expectedDueCents: due + 500,
    });
  const oil = { type: "product", name: "Oil", unitPriceCents: 2000, quantity: 2, providerId };
  // $40 and two at $20, less $16 spread over both lines: $32 each.
  await checkOut(discounted.id, [oil], 1600, 6400);
  const { saleId } = await checkOut(old.id, [oil], 0, 8000);
  const items = await admin.from("sale_items").select("id").eq("sale_id", saleId).eq("name", "Oil");
  if (items.error) throw items.error;
  await call("daily-totals", "refundSale", {
    saleId,
    itemIds: items.data.map((item) => item.id),
    tipCents: 0,
    method: "cash",
  });
  const mistake = await checkOut(voided.id, [], 1000, 3000);
  await call("daily-totals", "voidSale", { saleId: mistake.saleId });

  await page.goto("/owner/analytics");
  const cells = (name: string) =>
    page.getByRole("row").filter({ hasText: name }).getByRole("cell").allTextContents();
  await expect(page.getByRole("rowheader", { name: "Products" })).toBeVisible();
  // List price twice (never checked out, and voided), $32 discounted, $40 from the old visit.
  // Per hour, the three visits of half an hour in these 30 days: $40, $32 and $40.
  expect(await cells("Test Cut")).toEqual(["$152", "$74.67", "4", "$38", "1.5"]);
  expect(await cells("Products")).toEqual(["$32", "—", "4", "$8", "—"]);
  expect(await cells("Oil")).toEqual(["$32", "—", "4", "$8", "—"]);
  await expect(page.getByText("Test Cut brought in the most, $152.")).toBeVisible();
  // With one barber there is nobody to compare.
  await expect(page.getByRole("heading", { name: "Sales by provider" })).toHaveCount(0);

  // The file holds the same figures, and nobody's name but the provider's.
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download these numbers" }).click();
  const file = await download;
  const today = toShopDate(new Date(), "America/Chicago");
  const dates = `${addDays(today, -30)},${today}`;
  expect(file.suggestedFilename()).toBe(`analytics-${dates.replace(",", "-to-")}.csv`);
  let csv = "";
  for await (const chunk of await file.createReadStream()) csv += chunk;
  expect(csv.trimEnd().split("\r\n").slice(1)).toEqual([
    `${dates},Service,Test Cut,4,152.00,38.00,1.50,74.67`,
    `${dates},Product,Oil,4,32.00,8.00,,`,
    `${dates},Provider,Test Provider,4,184.00,46.00,1.50,74.67`,
  ]);
});

test("the sales tables sort by any column, with the keyboard too", async ({ page }) => {
  const shop = await createShopOnTrial();
  const customer = await createUser("customer");
  await addBooking(shop, customer.id, new Date(Date.now() - 3 * DAY_MS), { status: "completed" });
  const startsAt = new Date(Date.now() - 2 * DAY_MS);
  const long = await addBooking(shop, customer.id, startsAt, { status: "completed" });
  const color = await admin
    .from("services")
    .insert({ shop_id: shop.id, name: "Color", duration_minutes: 120, price_cents: 14_500 })
    .select("id")
    .single();
  if (color.error) throw color.error;
  // $145 for two hours is less per hour than $40 for half an hour.
  const changed = await admin
    .from("bookings")
    .update({
      service_id: color.data.id,
      price_cents: 14_500,
      ends_at: new Date(startsAt.getTime() + 2 * 60 * 60 * 1000).toISOString(),
    })
    .eq("id", long.id);
  expect(changed.error).toBeNull();

  await page.goto("/auth?next=/owner/analytics");
  await fillSignIn(page, shop.owner.email);
  const table = page
    .getByRole("table")
    .filter({ has: page.getByRole("columnheader", { name: "Service" }) });
  const order = table.getByRole("rowheader");
  const sales = table.getByRole("columnheader", { name: "Sales" });
  const perHour = table.getByRole("columnheader", { name: "Per hour" });
  await expect(order).toHaveText(["Color", "Test Cut"]);
  await expect(sales).toHaveAttribute("aria-sort", "descending");

  await perHour.getByRole("button").focus();
  await page.keyboard.press("Enter");
  await expect(order).toHaveText(["Test Cut", "Color"]);
  await expect(perHour).toHaveAttribute("aria-sort", "descending");
  await expect(sales).not.toHaveAttribute("aria-sort");
  await page.keyboard.press("Enter");
  await expect(order).toHaveText(["Color", "Test Cut"]);
  await expect(perHour).toHaveAttribute("aria-sort", "ascending");

  const service = table.getByRole("columnheader", { name: "Service" }).getByRole("button");
  await service.click();
  await expect(order).toHaveText(["Color", "Test Cut"]);
  await service.click();
  await expect(order).toHaveText(["Test Cut", "Color"]);
});

test("the AI briefing is sent no client's name, and replaces one written before that", async ({
  page,
}) => {
  const shop = await createShopOnTrial();
  // Providers are named in the briefing, so a name nobody else has finds this shop's requests.
  const providerName = `Provider ${randomUUID()}`;
  const renamed = await admin
    .from("providers")
    .update({ display_name: providerName })
    .eq("shop_id", shop.id);
  expect(renamed.error).toBeNull();
  const customer = await createUser("customer");
  for (const daysAgo of [6, 5, 4]) {
    await addBooking(shop, customer.id, new Date(Date.now() - daysAgo * DAY_MS), {
      customer_name: "Zelda Quimby",
      status: "completed",
    });
  }
  await addBooking(shop, shop.owner.id, new Date(Date.now() - 3 * DAY_MS), {
    customer_name: "Otis Farrow",
    customer_phone: "210-555-1001",
    source: "walk_in",
    status: "completed",
  });
  const briefing = page.getByText("Haircuts lead your sales.");
  const fingerprint = async () => {
    const { data, error } = await admin
      .from("analytics_insights")
      .select("input_fingerprint")
      .eq("shop_id", shop.id)
      .single();
    if (error) throw error;
    return data.input_fingerprint;
  };

  await page.goto("/auth?next=/owner/analytics");
  await fillSignIn(page, shop.owner.email);
  await expect(briefing).toBeVisible();
  // The owner still sees who comes back.
  await expect(page.getByRole("listitem").filter({ hasText: "Zelda Quimby" })).toBeVisible();
  const current = await fingerprint();

  // The same numbers, in a briefing from before the names were left out.
  const old = {
    input_fingerprint: current.replace(/^v\d+/, "v1"),
    payload: { headline: "Zelda Quimby came most.", drivers: [], actions: [], risks: [] },
  };
  const aged = await admin.from("analytics_insights").update(old).eq("shop_id", shop.id);
  expect(aged.error).toBeNull();
  await page.reload();
  await expect(briefing).toBeVisible();
  await expect(page.getByText("Zelda Quimby came most.")).toHaveCount(0);
  expect(await fingerprint()).toBe(current);

  const requests = briefingRequests(providerName);
  expect(requests).toHaveLength(2);
  for (const request of requests) {
    expect(request).not.toMatch(/Zelda|Quimby|Otis|Farrow/);
    expect(request).toContain("1 client came more than once, at most 3 times");
  }
});

test("the AI briefing is written again when sales move between providers", async ({ page }) => {
  const shop = await createShopOnTrial();
  const customer = await createUser("customer");
  const visits = [];
  for (const daysAgo of [6, 5, 4]) {
    const startsAt = new Date(Date.now() - daysAgo * DAY_MS);
    visits.push(await addBooking(shop, customer.id, startsAt, { status: "completed" }));
  }
  const name = `Provider ${randomUUID()}`;
  const second = await admin
    .from("providers")
    .insert({ shop_id: shop.id, display_name: name, is_active: false })
    .select("id")
    .single();
  if (second.error) throw second.error;
  const giveToSecond = async (bookingId: string) => {
    const moved = await admin
      .from("bookings")
      .update({ provider_id: second.data.id })
      .eq("id", bookingId);
    expect(moved.error).toBeNull();
  };
  const openBriefing = async () => {
    const outcome = await callServerFn(
      page,
      "/src/lib/analytics-insights.functions.ts",
      "getAnalyticsInsights",
      { shopId: shop.id, days: 30 },
    );
    expect(outcome).toContain("Haircuts lead your sales.");
  };
  await page.goto("/auth?next=/account");
  await fillSignIn(page, shop.owner.email);
  await expect(page.getByRole("button", { name: "Delete my account" })).toBeVisible();

  await giveToSecond(visits[0]!.id);
  await openBriefing();
  await openBriefing();
  // Nothing changed in between, so the saved one was shown.
  expect(briefingRequests(name)).toHaveLength(1);
  // Every total stays the same; only who made the sales changes.
  await giveToSecond(visits[1]!.id);
  await openBriefing();
  expect(briefingRequests(name)).toHaveLength(2);
  await page.goto("/owner/analytics");
  await expect(page.getByRole("heading", { name: "Sales by provider" })).toBeVisible();
});

const ANALYTICS = ["/src/lib/analytics.functions.ts", "getShopAnalytics"] as const;

test("lost appointments are what was cancelled or missed, not a booking left at payment", async ({
  page,
}) => {
  const shop = await createShopOnTrial();
  const providerName = `Provider ${randomUUID()}`;
  const renamed = await admin
    .from("providers")
    .update({ display_name: providerName })
    .eq("shop_id", shop.id);
  expect(renamed.error).toBeNull();
  const customer = await createUser("customer");
  const book = (daysAgo: number, details: Parameters<typeof addBooking>[3]) =>
    addBooking(shop, customer.id, new Date(Date.now() - daysAgo * DAY_MS), details);
  await book(6, { status: "completed" });
  await book(5, { status: "cancelled" });
  await book(4, { status: "no_show", price_cents: 6000 });
  // Paid, then cancelled by the shop: a real appointment that was lost.
  await book(3, { status: "cancelled", payment_status: "refunded", price_cents: 5000 });
  // Never booked: the client left at the payment page, before and after the app gave up on it.
  await book(2, { status: "cancelled", payment_status: "failed", price_cents: 90_000 });
  await book(1, { status: "pending", payment_status: "awaiting_payment", price_cents: 90_000 });
  await book(40, { status: "cancelled", payment_status: "failed", price_cents: 90_000 });

  await page.goto("/auth?next=/owner/analytics");
  await fillSignIn(page, shop.owner.email);
  await expect(page.getByText("Haircuts lead your sales.")).toBeVisible();
  const outcome = await callServerFn(page, ...ANALYTICS, { shopId: shop.id, days: 30 });
  const analytics: ShopAnalytics = JSON.parse(outcome.slice("returned ".length));
  expect(analytics.lost).toEqual({ cancelled: 2, noShow: 1, cents: 15_000 });
  expect(analytics.kpis.appointments).toEqual({ current: 4, previous: 0 });
  expect(analytics.series.reduce((total, day) => total + day.total, 0)).toBe(4);

  await expect(
    page.getByText(
      "You lost 3 of 4 appointments, worth $150 at list prices: 2 were cancelled and 1 didn't show up.",
    ),
  ).toBeVisible();
  await expect(page.getByText("Not confirmed")).toHaveCount(0);

  const [request] = briefingRequests(providerName);
  expect(request).toContain("2 cancellations and 1 no-shows out of 4 appointments");
  expect(request).toContain("Lost appointments at list prices: $150");
});

test("money received has a bar for each day it came in, and the total of the period before", async ({
  page,
}) => {
  const shop = await createShopOnTrial();
  const customer = await createUser("customer");
  const paid = (daysAgo: number, cents: number, status: "completed" | "pending" = "completed") => {
    const at = new Date(Date.now() - daysAgo * DAY_MS);
    return addBooking(shop, customer.id, at, {
      status,
      payment_status: "paid",
      paid_at: at.toISOString(),
      amount_paid_cents: cents,
    });
  };
  await paid(2, 5000);
  await paid(4, 2500);
  await paid(40, 6000);
  // Its time has passed and nobody confirmed it: neither kept nor lost.
  await paid(5, 0, "pending");

  await page.goto("/auth?next=/owner/analytics");
  await fillSignIn(page, shop.owner.email);
  const panel = page
    .locator("section")
    .filter({ has: page.getByRole("heading", { name: "Money received", exact: true }) })
    .last();
  await expect(panel).toContainText(
    /You received \$75, \$15 more than in the 30 days before\. Your best day was \w+day, \w+ \d+\./,
  );
  await expect(panel).toContainText(/These 30 days\$75The 30 days before\$60/);
  await expect(panel.locator(".recharts-bar-rectangle path")).toHaveCount(2);
  await expect(
    page.getByText("Nobody cancelled or missed any of your 3 appointments."),
  ).toBeVisible();
  await expect(page.getByText("Not confirmed")).toBeVisible();
});

test("an hour is as full as the time booked in it, not the appointments that start in it", async ({
  page,
}) => {
  const shop = await createShopOnTrial({ timeZone: SHOP_ZONE });
  const customer = await createUser("customer");
  const date = addDays(toShopDate(new Date(), SHOP_ZONE), -2);
  const startsAt = toInstant(date, "13:30", SHOP_ZONE);
  const ninetyMinutes = new Date(startsAt.getTime() + 90 * 60 * 1000).toISOString();
  await addBooking(shop, customer.id, startsAt, { status: "completed", ends_at: ninetyMinutes });
  // Cancelled, so its time was free again.
  await addBooking(shop, customer.id, toInstant(date, "10:00", SHOP_ZONE), { status: "cancelled" });
  // Before the shop opens.
  await addBooking(shop, customer.id, toInstant(date, "07:00", SHOP_ZONE), { status: "completed" });

  await page.goto("/auth?next=/account");
  await fillSignIn(page, shop.owner.email);
  await expect(page.getByRole("button", { name: "Delete my account" })).toBeVisible();
  const outcome = await callServerFn(page, ...ANALYTICS, { shopId: shop.id, from: date, to: date });
  const { utilization }: ShopAnalytics = JSON.parse(outcome.slice("returned ".length));
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
  expect(utilization.fullness.filter((hour) => hour.fullPct > 0)).toEqual([
    { weekday, hour: 13, fullPct: 50, openMinutes: 60 },
    { weekday, hour: 14, fullPct: 100, openMinutes: 60 },
  ]);
  expect(utilization.outsideMinutes).toBe(30);
  expect(utilization.bookedMinutes).toBe(120);

  await page.goto("/owner/analytics");
  await expect(page.getByText("0.5h were booked outside your opening hours")).toBeVisible();
});

test("chosen dates count whole days on the shop's clock, and nothing outside them", async ({
  page,
}) => {
  const shop = await createShopOnTrial({ timeZone: SHOP_ZONE });
  const customer = await createUser("customer");
  const today = toShopDate(new Date(), SHOP_ZONE);
  const [from, to] = [addDays(today, -20), addDays(today, -11)];
  const inside = [toInstant(from, "00:00", SHOP_ZONE), toInstant(to, "23:30", SHOP_ZONE)];
  const outside = [
    toInstant(addDays(from, -1), "23:30", SHOP_ZONE),
    toInstant(addDays(to, 1), "00:00", SHOP_ZONE),
  ];
  const visits = [];
  for (const startsAt of [...inside, ...outside]) {
    visits.push(await addBooking(shop, customer.id, startsAt, { status: "confirmed" }));
  }
  const rated = [
    ...inside.map((at) => ({ at, rating: 5 })),
    ...outside.map((at) => ({ at, rating: 1 })),
  ];
  const saved = await Promise.all([
    admin
      .from("customer_feedback")
      .insert(
        rated.map((r) => ({ shop_id: shop.id, rating: r.rating, created_at: r.at.toISOString() })),
      ),
    admin.from("survey_invites").insert(
      rated.map((r) => ({
        shop_id: shop.id,
        customer_email: customer.email,
        sent_at: r.at.toISOString(),
      })),
    ),
  ]);
  for (const { error } of saved) expect(error).toBeNull();

  await page.goto("/auth?next=/account");
  await fillSignIn(page, shop.owner.email);
  await expect(page.getByRole("button", { name: "Delete my account" })).toBeVisible();
  const call = async (path: string, name: string, data: object) => {
    const outcome = await callServerFn(page, path, name, { shopId: shop.id, ...data });
    expect(outcome).toMatch(/^returned/);
    return JSON.parse(outcome.slice("returned ".length));
  };
  // Sold for $30 inside the dates, and voided today: after them.
  const { saleId } = await call("/src/lib/checkout.functions.ts", "completeSale", {
    bookingId: visits[0]!.id,
    requestId: randomUUID(),
    lines: [{ type: "booked", providerId: null }],
    discountCents: 1000,
    tipCents: 0,
    tipProviderId: null,
    payments: [{ method: "cash", amountCents: 3000 }],
    expectedDueCents: 3000,
  });
  moveSale(saleId, inside[0]!);
  await call("/src/lib/daily-totals.functions.ts", "voidSale", { saleId, requestId: randomUUID() });

  const analytics: ShopAnalytics = await call(...ANALYTICS, { from, to });
  expect(analytics.kpis.appointments).toEqual({ current: 2, previous: 1 });
  expect(analytics.kpis.avgRating).toEqual({ current: 5, previous: 1 });
  // The money came in on that day, and went back on another one.
  expect(analytics.kpis.revenueCollectedCents.current).toBe(3000);
  expect(analytics.series.map((day) => day.bucket)).toEqual(
    Array.from({ length: 10 }, (_, i) => addDays(from, i)),
  );
  expect(analytics.surveys.invitesSent).toBe(2);
  expect(analytics.surveys.ratingCounts).toContainEqual({ rating: 5, count: 2 });
  expect(analytics.surveys.ratingCounts).toContainEqual({ rating: 1, count: 0 });
  // The voided sale never happened, so both appointments count once, at their list price.
  expect(analytics.services.map((s) => [s.name, s.bookings, s.revenueCents])).toEqual([
    ["Test Cut", 2, 8000],
  ]);
  expect(analytics.utilization.openMinutes).toBe(10 * 9 * 60);

  const refused = (data: object) => callServerFn(page, ...ANALYTICS, { shopId: shop.id, ...data });
  expect(await refused({ from: today, to: addDays(today, 1) })).toBe(
    "threw Dates can't be after today.",
  );
  expect(await refused({ from })).toMatch(/^threw .*both dates/s);

  await page.goto("/owner/analytics");
  await expect(page.getByRole("button", { name: "30 days" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.getByRole("button", { name: "Custom" }).click();
  await page.getByLabel("From").fill(from);
  await page.getByLabel("To", { exact: true }).fill(to);
  await page.getByRole("button", { name: "Show" }).click();
  await expect(page.getByRole("row").filter({ hasText: "Test Cut" })).toContainText("$80");
  await expect(page.getByText("The AI briefing covers the set periods only")).toBeVisible();
  await expect(page.getByRole("button", { name: "Custom" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  // The browser refuses dates in the wrong order, so the numbers stay.
  await page.getByLabel("To", { exact: true }).fill(addDays(from, -1));
  await page.getByRole("button", { name: "Show" }).click();
  expect(await page.getByLabel("From").evaluate((e: HTMLInputElement) => e.validity.valid)).toBe(
    false,
  );
  await expect(page.getByRole("row").filter({ hasText: "Test Cut" })).toContainText("$80");
  await expect(page.getByText(/couldn't load/)).toHaveCount(0);
  await page.getByRole("button", { name: "7 days" }).click();
  await expect(page.getByLabel("From")).toHaveCount(0);
});

const CLIENT_RETURN = ["/src/lib/client-return.functions.ts", "getClientReturn"] as const;

test("the page shows how many new clients came back, whatever dates are chosen", async ({
  page,
}) => {
  const shop = await createShopOnTrial();
  const [loyal, once, recent] = [
    await createUser("customer"),
    await createUser("customer"),
    await createUser("customer"),
  ];
  const visit = (client: { id: string }, daysAgo: number) =>
    addBooking(shop, client.id, new Date(Date.now() - daysAgo * DAY_MS), { status: "completed" });
  await visit(loyal, 100);
  await visit(loyal, 70);
  await visit(once, 100);
  await visit(recent, 3);

  await page.goto("/auth?next=/owner/analytics");
  await fillSignIn(page, shop.owner.email);
  const panel = page.locator("section").filter({ hasText: "Do new clients come back?" });
  const cells = (row: number) => panel.getByRole("row").nth(row).getByRole("cell");
  const showsBoth = async () => {
    await expect(panel.getByRole("row")).toHaveCount(3);
    await expect(cells(1).nth(1)).toHaveText("1");
    await expect(cells(1).nth(2)).toHaveText("Too early to tell");
    await expect(cells(2).nth(1)).toHaveText("2");
    await expect(cells(2).nth(2)).toHaveText("1 (50%)");
    await expect(panel).toContainText(/1 of \w+'s 2 new clients was back within 60 days\./);
    await expect(panel).toContainText(/Your only client in these (30|7) days was new\./);
  };
  await showsBoth();
  await page.getByRole("button", { name: "7 days" }).click();
  await expect(page.getByRole("button", { name: "7 days" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await showsBoth();
});

const FILL_WEEK = ["/src/lib/fill-week.functions.ts", "getFillWeek"] as const;

test("the page opens with the month's money, open hours and overdue clients", async ({ page }) => {
  const shop = await createShopOnTrial({ timeZone: SHOP_ZONE });
  const customer = await createUser("customer");
  const booked = await createUser("customer");
  const today = toShopDate(new Date(), SHOP_ZONE);
  const tomorrow = addDays(today, 1);
  const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS);
  const paid = await addBooking(shop, customer.id, daysAgo(60), {
    customer_name: "Dana Overdue",
    customer_phone: "210-555-1001",
    status: "completed",
  });
  // Also last seen 60 days ago, but coming back tomorrow for an hour.
  await addBooking(shop, booked.id, daysAgo(61), {
    customer_name: "Sam Booked",
    status: "completed",
  });
  const tomorrowAt = (time: string) => toInstant(tomorrow, time, SHOP_ZONE);
  await addBooking(shop, booked.id, tomorrowAt("10:00"), {
    customer_name: "Sam Booked",
    ends_at: tomorrowAt("11:00").toISOString(),
    status: "confirmed",
  });
  const expense = await admin.from("expenses").insert({
    shop_id: shop.id,
    category: "supplies",
    amount_cents: 1000,
    expense_date: today,
  });
  expect(expense.error).toBeNull();

  await page.goto("/auth?next=/account");
  await fillSignIn(page, shop.owner.email);
  await expect(page.getByRole("button", { name: "Delete my account" })).toBeVisible();
  const sale = await callServerFn(page, "/src/lib/checkout.functions.ts", "completeSale", {
    shopId: shop.id,
    bookingId: paid.id,
    requestId: randomUUID(),
    lines: [{ type: "booked", providerId: null }],
    discountCents: 0,
    tipCents: 500,
    tipProviderId: null,
    payments: [{ method: "cash", amountCents: 4500 }],
    expectedDueCents: 4500,
  });
  expect(sale).toMatch(/^returned/);

  await page.goto("/owner/analytics");
  // $45 with a $5 tip, less $10 of supplies.
  const month = page.getByRole("region", { name: /so far$/ });
  await expect(month).toContainText("Received$45");
  await expect(month).toContainText("Profit$30");
  const week = page.getByRole("region", { name: "Fill the week" });
  await expect(week.getByRole("listitem")).toHaveCount(7);
  await expect(week.getByRole("listitem").nth(1)).toContainText("8h open of 9h");
  const overdue = page.getByRole("region", { name: "Overdue clients" });
  await expect(overdue.getByRole("listitem")).toHaveCount(1);
  await expect(overdue.getByRole("listitem")).toContainText("Dana Overdue");
  await expect(overdue.getByRole("link", { name: "Email" })).toHaveAttribute(
    "href",
    new RegExp(`^mailto:${customer.email}\\?subject=.+Dana.+${shop.slug}`),
  );
  await expect(overdue.getByRole("link", { name: "Text" })).toHaveAttribute(
    "href",
    /^sms:210-555-1001\?&body=Hi%20Dana/,
  );

  // The setup tour never ran on this device, and must not take over a direct link.
  await overdue.getByRole("link", { name: "See all in Clients (1)" }).click();
  await expect(page.getByRole("tab", { name: "Clients" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("button", { name: "Skip tour" })).toHaveCount(0);
  await page.goBack();
  await month.getByRole("link", { name: "See the month" }).click();
  const rows = page.getByTestId("month-totals").locator("dl > div");
  await expect(rows.first()).toHaveText("Money received$45.00");
  await expect(rows.filter({ hasText: /^Profit\$/ })).toHaveText("Profit$30.00");
});

test("the numbers, open hours and overdue clients are only for the owner, with a plan", async ({
  page,
}) => {
  const shop = await createShopOnTrial();
  const other = await createShopOnTrial();
  const ended = await createShopOnTrial();
  const removed = await admin.from("subscriptions").delete().eq("shop_id", ended.id);
  expect(removed.error).toBeNull();

  await page.goto("/auth?next=/account");
  await fillSignIn(page, shop.owner.email);
  await expect(page.getByRole("button", { name: "Delete my account" })).toBeVisible();
  expect(await callServerFn(page, ...FILL_WEEK, { shopId: shop.id })).toContain('"locked":false');
  expect(await callServerFn(page, ...FILL_WEEK, { shopId: other.id })).toBe("threw Not your shop");
  const yesterday = addDays(toShopDate(new Date(), "America/Chicago"), -1);
  const dates = { from: yesterday, to: yesterday };
  expect(await callServerFn(page, ...CLIENT_RETURN, { shopId: other.id })).toBe(
    "threw Not your shop",
  );
  expect(await callServerFn(page, ...ANALYTICS, { shopId: other.id, ...dates })).toBe(
    "threw Not your shop",
  );

  const moved = await admin.from("shops").update({ owner_id: shop.owner.id }).eq("id", ended.id);
  expect(moved.error).toBeNull();
  expect(await callServerFn(page, ...FILL_WEEK, { shopId: ended.id })).toBe(
    'returned {"locked":true}',
  );
  expect(await callServerFn(page, ...CLIENT_RETURN, { shopId: ended.id })).toBe(
    'returned {"locked":true}',
  );
  expect(await callServerFn(page, ...ANALYTICS, { shopId: ended.id, ...dates })).toContain(
    '"locked":true',
  );
});

for (const [broken, stillThere] of [
  ["getMonthTotals", "Fill the week"],
  ["getFillWeek", "Sales by service"],
  ["getShopAnalytics", "Fill the week"],
  ["getClientReturn", "Sales by service"],
] as const) {
  test(`the rest of the page still works when ${broken} fails`, async ({ page }) => {
    const shop = await createShopOnTrial();
    const customer = await createUser("customer");
    await addBooking(shop, customer.id, new Date(Date.now() - DAY_MS), { status: "completed" });
    await page.route(/\/_serverFn\//, (route) =>
      calls(route.request().url(), broken) ? route.abort() : route.continue(),
    );
    await page.goto("/auth?next=/owner/analytics");
    await fillSignIn(page, shop.owner.email);
    await expect(page.getByRole("heading", { name: stillThere })).toBeVisible({ timeout: 25_000 });
    await expect(page.getByRole("heading", { name: "Something went wrong" })).toHaveCount(0);
    await expect(page.getByText(/couldn't load/)).toBeVisible({ timeout: 25_000 });
    // New and returning clients come from two requests, and each shows without the other.
    const clients = page.locator("section").filter({ hasText: "Do new clients come back?" });
    await expect(clients.getByText(/Your only client in these 30 days was new/)).toHaveCount(
      broken === "getShopAnalytics" ? 0 : 1,
    );
    await expect(clients.getByRole("table")).toHaveCount(broken === "getClientReturn" ? 0 : 1);
  });
}

const CONTACTS = "/src/lib/client-contacts.functions.ts";

const contactsOf = async (shopId: string) => {
  const { data, error } = await admin
    .from("client_contacts")
    .select("id, booking_id, contacted_on")
    .eq("shop_id", shopId);
  expect(error).toBeNull();
  return data ?? [];
};

/** Waits for the save a tap starts, which the page itself doesn't wait for. */
const tap = async (page: Page, link: Locator) => {
  const saved = page.waitForResponse((response) => calls(response.url(), "recordClientContact"));
  await link.click();
  expect((await saved).ok()).toBe(true);
};

test("tapping Email or Text records the client once a day, also a walk-in", async ({ page }) => {
  const shop = await createShopOnTrial({ timeZone: SHOP_ZONE });
  const customer = await createUser("customer");
  const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS);
  const dana = { customer_name: "Dana Overdue", customer_phone: "210-555-1001" };
  await addBooking(shop, customer.id, daysAgo(90), { ...dana, status: "completed" });
  const danaLatest = await addBooking(shop, customer.id, daysAgo(60), {
    ...dana,
    status: "completed",
  });
  // Both walk-ins are held by the owner's account, so only the phone number tells them apart.
  const walkIn = (name: string, phone: string, days: number) =>
    addBooking(shop, shop.owner.id, daysAgo(days), {
      customer_name: name,
      customer_phone: phone,
      source: "walk_in",
      status: "completed",
    });
  await walkIn("Ava Walker", "(210) 555-1002", 80);
  const avaLatest = await walkIn("Ava Walker", "+1 210 555 1002", 70);
  await walkIn("Liam Walker", "210-555-1003", 50);

  const dayBefore = toShopDate(new Date(), SHOP_ZONE);
  await page.goto("/auth?next=/owner/analytics");
  await fillSignIn(page, shop.owner.email);
  const overdue = page.getByRole("region", { name: "Overdue clients" });
  const row = overdue.getByRole("listitem").filter({ hasText: "Dana Overdue" });
  await tap(page, row.getByRole("link", { name: "Email" }));
  // The Clients tab has the same buttons, in the list and in a client's details.
  await overdue.getByRole("link", { name: /See all in Clients/ }).click();
  const danaRow = page.getByRole("row").filter({ hasText: "Dana Overdue" });
  await expect(danaRow).toContainText("Contacted today");
  await tap(page, danaRow.getByRole("link", { name: "Text" }));
  const [contact, ...more] = await contactsOf(shop.id);
  expect(more).toEqual([]);
  expect(contact.booking_id).toBe(danaLatest.id);
  expect([dayBefore, toShopDate(new Date(), SHOP_ZONE)]).toContain(contact.contacted_on);

  const ava = page.getByRole("row").filter({ hasText: "Ava Walker" });
  await tap(page, ava.getByRole("link", { name: "Text" }));
  await ava.getByText("Ava Walker").click();
  await tap(page, page.getByRole("dialog").getByRole("link", { name: "Text" }));
  const booked = (await contactsOf(shop.id)).map((saved) => saved.booking_id);
  expect(booked.sort()).toEqual([danaLatest.id, avaLatest.id].sort());

  // Undo removes only that record, and asking twice does no harm.
  for (let i = 0; i < 2; i += 1) {
    const undone = await callServerFn(page, CONTACTS, "undoClientContact", {
      shopId: shop.id,
      contactId: contact.id,
    });
    expect(undone).toMatch(/^returned/);
  }
  expect((await contactsOf(shop.id)).map((saved) => saved.booking_id)).toEqual([avaLatest.id]);
});

test("only the shop's owner can record or undo a contact", async ({ page }) => {
  const shop = await createShopOnTrial();
  const other = await createShopOnTrial();
  const customer = await createUser("customer");
  const visit = await addBooking(shop, customer.id, new Date(Date.now() - 60 * DAY_MS), {
    status: "completed",
  });
  const saved = await admin
    .from("client_contacts")
    .insert({ shop_id: shop.id, booking_id: visit.id, contacted_on: "2026-01-05" })
    .select("id")
    .single();
  expect(saved.error).toBeNull();
  const contactId = saved.data?.id;

  await page.goto("/auth?next=/account");
  await fillSignIn(page, other.owner.email);
  await expect(page.getByRole("button", { name: "Delete my account" })).toBeVisible();
  const record = (shopId: string) =>
    callServerFn(page, CONTACTS, "recordClientContact", { shopId, clientKey: customer.id });
  const undo = (shopId: string) =>
    callServerFn(page, CONTACTS, "undoClientContact", { shopId, contactId });
  expect(await record(shop.id)).toBe("threw You don't own this shop.");
  expect(await undo(shop.id)).toBe("threw You don't own this shop.");
  // Naming their own shop doesn't reach the other one's client or record either.
  expect(await record(other.id)).toBe("threw Client not found");
  await undo(other.id);
  expect(await contactsOf(shop.id)).toHaveLength(1);
  expect(await contactsOf(other.id)).toHaveLength(0);
});

test("the owner is told when a contact couldn't be saved, and the link still works", async ({
  page,
}) => {
  const shop = await createShopOnTrial();
  const customer = await createUser("customer");
  await addBooking(shop, customer.id, new Date(Date.now() - 60 * DAY_MS), { status: "completed" });
  await page.route(/\/_serverFn\//, (route) =>
    calls(route.request().url(), "recordClientContact") ? route.abort() : route.continue(),
  );
  await page.goto("/auth?next=/owner/analytics");
  await fillSignIn(page, shop.owner.email);
  const email = page
    .getByRole("region", { name: "Overdue clients" })
    .getByRole("link", { name: "Email" });
  // True when nothing stopped the browser from opening the owner's email app.
  await email.evaluate((link) =>
    window.addEventListener("click", (event) => {
      if (link.contains(event.target as Node)) {
        document.body.dataset["linkFollowed"] = String(!event.defaultPrevented);
      }
    }),
  );
  await email.click();
  await expect(page.locator("body")).toHaveAttribute("data-link-followed", "true");
  await expect(page.getByText("This contact may not have been saved")).toBeVisible();
});

test("a contacted client makes room for the next overdue one, until Undo or day 15", async ({
  page,
}) => {
  const shop = await createShopOnTrial({ timeZone: SHOP_ZONE });
  const today = toShopDate(new Date(), SHOP_ZONE);
  // The highest spending is first in the list, so "One" is contacted first and "Six" waits.
  const names = ["One", "Two", "Three", "Four", "Five", "Six", "Day Fourteen", "Day Fifteen"];
  const visits = [];
  for (const [i, name] of names.entries()) {
    visits.push(
      await addBooking(shop, shop.owner.id, new Date(Date.now() - (60 + i) * DAY_MS), {
        customer_name: `${name} Walker`,
        customer_phone: `210-555-10${10 + i}`,
        price_cents: 20_000 - i * 1000,
        source: "walk_in",
        status: "completed",
      }),
    );
  }
  const contactedOn = (visit: { id: string }, daysAgo: number) => ({
    shop_id: shop.id,
    booking_id: visit.id,
    contacted_on: addDays(today, -daysAgo),
  });
  const saved = await admin
    .from("client_contacts")
    .insert([contactedOn(visits[6], 14), contactedOn(visits[7], 15)]);
  expect(saved.error).toBeNull();

  await page.goto("/auth?next=/owner/analytics");
  await fillSignIn(page, shop.owner.email);
  const region = page.getByRole("region", { name: "Overdue clients" });
  const toContact = region.getByRole("list", { name: "Clients to contact" }).getByRole("listitem");
  const contacted = region.getByRole("list", { name: /^Contacted/ }).getByRole("listitem");
  const expectNames = async (rows: Locator, expected: string[]) => {
    await expect(rows).toHaveCount(expected.length);
    for (const [i, name] of expected.entries()) await expect(rows.nth(i)).toContainText(name);
  };
  await expectNames(toContact, ["One", "Two", "Three", "Four", "Five"]);
  await expectNames(contacted, ["Day Fourteen"]);

  await tap(page, toContact.first().getByRole("link", { name: "Text" }));
  await expectNames(toContact, ["Two", "Three", "Four", "Five", "Six"]);
  await expectNames(contacted, ["One", "Day Fourteen"]);
  await expect(contacted.first()).toContainText("Contacted today");
  await expect(region.getByText("Contacted in the last 14 days (2)")).toBeVisible();
  await expect(region).toContainText(
    "you contacted 3 clients. No bookings within 30 days after that yet. 3 still have time.",
  );
  // The Clients tab lists everyone who is overdue, contacted or not.
  await expect(region.getByRole("link", { name: "See all in Clients (8)" })).toBeVisible();

  await contacted.first().getByRole("button", { name: "Undo contacting One Walker" }).click();
  await expectNames(toContact, ["One", "Two", "Three", "Four", "Five"]);
  await expectNames(contacted, ["Day Fourteen"]);

  // Day fifteen is back among the ones to contact, after everyone who spent more.
  for (const visit of visits.slice(0, 6)) {
    const { error } = await admin.from("client_contacts").insert(contactedOn(visit, 1));
    expect(error).toBeNull();
  }
  await page.reload();
  await expectNames(toContact, ["Day Fifteen"]);
  await expect(contacted).toHaveCount(5);
  await expect(region.getByText("And 2 more in Clients.")).toBeVisible();
  await tap(page, toContact.first().getByRole("link", { name: "Text" }));
  await expect(region.getByText("Nobody else to contact right now.")).toBeVisible();

  await addBooking(shop, shop.owner.id, new Date(Date.now() + 3 * DAY_MS), {
    customer_name: "One Walker",
    customer_phone: "+1 (210) 555-1010",
    source: "walk_in",
    status: "confirmed",
  });
  await page.reload();
  await expect(region).toContainText(
    "1 booked within 30 days after that, worth $40 at list prices. 7 more still have time.",
  );
});

test("the overdue list and the Clients tab still show when contacts can't be read", async ({
  page,
}) => {
  const shop = await createShopOnTrial();
  const customer = await createUser("customer");
  const visit = await addBooking(shop, customer.id, new Date(Date.now() - 60 * DAY_MS), {
    customer_name: "Dana Overdue",
    status: "completed",
  });
  const saved = await admin
    .from("client_contacts")
    .insert({ shop_id: shop.id, booking_id: visit.id, contacted_on: "2026-01-05" });
  expect(saved.error).toBeNull();
  injectFault("contacts-lookup-fails", shop.id);

  await page.goto("/auth?next=/owner/analytics");
  await fillSignIn(page, shop.owner.email);
  const region = page.getByRole("region", { name: "Overdue clients" });
  await expect(region).toContainText("Dana Overdue");
  await region.getByRole("link", { name: /See all in Clients/ }).click();
  const row = page.getByRole("row").filter({ hasText: "Dana Overdue" });
  await expect(row).toBeVisible();
  await expect(row).not.toContainText("Contacted");
});
