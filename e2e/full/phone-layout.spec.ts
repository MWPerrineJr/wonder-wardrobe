import type { Page } from "@playwright/test";

import { addBooking, admin, createShopOnTrial, createUser, expect, fillSignIn } from "./helpers";
import { test } from "./helpers";

const DAY_MS = 24 * 60 * 60 * 1000;
const PHONE = { width: 375, height: 812 };
const DASHBOARD_TABS = [
  "Overview",
  "Sales",
  "Clients",
  "Shop details",
  "Services",
  "Your profile",
  "Hours",
  "Payments",
  "Links",
  "Calendar",
];
const PAGES = [
  { path: "/owner/feedback", content: "Total feedback" },
  { path: "/owner/analytics", content: "How full each hour is" },
  { path: "/owner/subscribe", content: "Your subscription" },
  { path: "/onboarding/owner", content: "Lowercase letters, numbers, and hyphens only." },
];

test.use({ viewport: PHONE });

/** The page itself must not scroll sideways; wide parts may scroll inside their own box. */
async function expectFitsPhone(page: Page, name: string) {
  // The icon font is blocked in tests, so each icon would be as wide as its name.
  await page.addStyleTag({
    content: ".material-symbols-outlined { display: inline-block; width: 1em; overflow: hidden }",
  });
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth), {
      message: `${name} is wider than a phone`,
      timeout: 3_000,
    })
    .toBeLessThanOrEqual(PHONE.width);
}

async function openDashboard(page: Page) {
  const shop = await createShopOnTrial();
  const customer = await createUser("customer");
  // The charts only draw once there is something to show.
  const yesterday = new Date(Date.now() - DAY_MS);
  await addBooking(shop, customer.id, yesterday, { status: "completed" });
  await page.goto("/auth?next=/owner");
  await fillSignIn(page, shop.owner.email);
  await page.getByRole("button", { name: "Skip tour" }).click();
  return shop;
}

test("every dashboard tab fits a phone", async ({ page }) => {
  await openDashboard(page);
  for (const name of DASHBOARD_TABS) {
    const tab = page.getByRole("tab", { name, exact: true });
    await tab.click();
    await expect(tab).toHaveAttribute("aria-selected", "true");
    await expect.soft(tab).toBeInViewport({ ratio: 0.9 });
    await expectFitsPhone(page, name);
  }
});

test("adding and listing expenses fits a phone", async ({ page }) => {
  const shop = await openDashboard(page);
  const long = { shop_id: shop.id, category: "licenses_training", amount_cents: 99_999_999 };
  const supplier = "Averyveryverylongsuppliernamewithoutanyspacesinit";
  const today = new Date(Date.now() - DAY_MS).toISOString().slice(0, 10);
  const expense = await admin
    .from("expenses")
    .insert({ ...long, supplier, note: supplier.repeat(3), expense_date: today });
  const repeating = await admin
    .from("repeating_expenses")
    .insert({ ...long, supplier, day_of_month: 31, start_month: "2099-01-01" });
  if (expense.error || repeating.error) throw expense.error ?? repeating.error;
  await page.getByRole("tab", { name: "Sales", exact: true }).click();
  await page.getByRole("tab", { name: "Expenses" }).click();
  await expect(page.getByRole("region", { name: "Repeating expenses" })).toBeVisible();
  await expectFitsPhone(page, "Expenses");
  await page.getByRole("button", { name: "Change" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expectFitsPhone(page, "Change repeating expense");
});

test("a month's profit fits a phone", async ({ page }) => {
  const shop = await openDashboard(page);
  const today = new Date(Date.now() - DAY_MS).toISOString().slice(0, 10);
  const { error } = await admin.from("expenses").insert({
    shop_id: shop.id,
    category: "equipment",
    amount_cents: 99_999_999,
    expense_date: today,
  });
  if (error) throw error;
  await page.getByRole("tab", { name: "Sales", exact: true }).click();
  await page.getByRole("tab", { name: "By month" }).click();
  await expect(page.getByTestId("month-totals")).toBeVisible();
  await expectFitsPhone(page, "By month");
});

for (const { path, content } of PAGES) {
  test(`${path} fits a phone`, async ({ page }) => {
    await openDashboard(page);
    await page.goto(path);
    await expect(page.getByText(content)).toBeVisible();
    await expectFitsPhone(page, path);
  });
}

test("choosing and paying for a plan fits a phone", async ({ page }) => {
  const shop = await openDashboard(page);
  const { error } = await admin.from("subscriptions").delete().eq("shop_id", shop.id);
  if (error) throw error;
  const billing = `/owner/subscribe?shop=${shop.id}`;
  for (const [path, content] of [
    [billing, "Choose a plan to keep your shop live"],
    [`/owner/subscribe/checkout?shop=${shop.id}&price=analytics_monthly`, "Back to plans"],
    [`${billing}&billing=complete`, "Setting up your plan…"],
  ] as const) {
    await page.goto(path);
    await expect(page.getByText(content)).toBeVisible();
    await expectFitsPhone(page, path);
  }
});

test("the checkout ticket fits a phone, with Finish always in reach", async ({ page }) => {
  const shop = await createShopOnTrial();
  const customer = await createUser("customer");
  await addBooking(shop, customer.id, new Date(), { status: "confirmed" });
  await page.goto("/auth?next=/provider");
  await fillSignIn(page, shop.owner.email);
  await page.getByRole("button", { name: "Check out" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Product name").fill("A beard oil with quite a long name");
  await dialog.getByLabel("Product price").fill("18");
  await dialog.getByRole("button", { name: "Add product" }).click();
  await dialog.getByLabel("Tip ($)").fill("10");
  await dialog.getByRole("button", { name: "Split" }).click();

  const extraWidth = await dialog.evaluate((box) => box.scrollWidth - box.clientWidth);
  expect.soft(extraWidth, "the ticket scrolls sideways").toBe(0);
  await dialog.evaluate((box) => box.scrollTo(0, 0));
  await expect(dialog.getByRole("button", { name: /Finish sale/ })).toBeInViewport({ ratio: 1 });
});

test("starter services show whole minutes and prices on a phone", async ({ page }) => {
  await openDashboard(page);
  await page.goto("/onboarding/owner");
  for (const [placeholder, longest] of [
    ["Service name", "Classic Haircut"],
    ["Min", "120"],
    ["Price", "35.50"],
  ] as const) {
    const field = page.getByPlaceholder(placeholder).first();
    await expect(field).toBeVisible();
    const spare = await field.evaluate((input, text) => {
      const style = getComputedStyle(input);
      const pen = document.createElement("canvas").getContext("2d")!;
      pen.font = style.font;
      const room =
        input.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      return room - pen.measureText(text).width;
    }, longest);
    expect.soft(spare, `${placeholder} has no room for ${longest}`).toBeGreaterThanOrEqual(0);
  }
});

test("the note under the capacity chart can be read in full on a phone", async ({ page }) => {
  await openDashboard(page);
  await page.goto("/owner/analytics");
  const note = page.getByText(/Time off isn't counted/);
  await expect(note).toBeVisible();
  const box = await note.boundingBox();
  expect(box!.x + box!.width).toBeLessThanOrEqual(PHONE.width);
});

test("sales per hour can be read on a phone without swiping, beside long names", async ({
  page,
}) => {
  const shop = await openDashboard(page);
  const name = "Balayage with toner, treatment and a long blow-dry";
  const renamed = await Promise.all([
    admin.from("services").update({ name }).eq("shop_id", shop.id),
    admin.from("providers").update({ display_name: name }).eq("shop_id", shop.id),
  ]);
  for (const { error } of renamed) expect(error).toBeNull();
  // The table by provider only shows with a former barber's sales beside the owner's.
  const visit = await addBooking(shop, shop.owner.id, new Date(Date.now() - 3 * DAY_MS), {
    status: "completed",
  });
  const former = await admin
    .from("providers")
    .insert({ shop_id: shop.id, display_name: `Former ${name}`, is_active: false })
    .select("id")
    .single();
  if (former.error) throw former.error;
  const moved = await admin
    .from("bookings")
    .update({ provider_id: former.data.id })
    .eq("id", visit.id);
  expect(moved.error).toBeNull();
  await page.goto("/owner/analytics");
  const headings = page.getByRole("columnheader", { name: "Per hour" });
  await expect(headings).toHaveCount(2);
  for (const heading of await headings.all()) {
    // The table scrolls inside its own box, which hides what's past its edge.
    const hidden = await heading.evaluate((cell) => {
      const box = cell.closest("table")!.parentElement!;
      return cell.getBoundingClientRect().right - box.getBoundingClientRect().right;
    });
    expect(hidden).toBeLessThanOrEqual(0);
  }
  // The rest has no room, until the phone is held sideways.
  const rest = page.getByRole("columnheader", {
    name: /^(Sold|Avg price|Visits|Avg ticket|Rating)$/,
  });
  await expect(rest).toHaveCount(0);
  await expect(page.getByRole("columnheader", { name: "Sales" })).toHaveCount(2);
  await expect(page.getByText("Turn your phone sideways").first()).toBeVisible();
  await page.setViewportSize({ width: PHONE.height, height: PHONE.width });
  await expect(rest).toHaveCount(5);
  await expect(page.getByText("Turn your phone sideways").first()).toBeHidden();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test("choosing dates for the numbers fits a phone", async ({ page }) => {
  await openDashboard(page);
  await page.goto("/owner/analytics");
  await page.getByRole("button", { name: "Custom" }).click();
  const show = page.getByRole("button", { name: "Show" });
  await show.click();
  await expect(page.getByText("The AI briefing covers the set periods only")).toBeVisible();
  // The row of buttons hides what doesn't fit, so the page's own width wouldn't show it.
  for (const button of [page.getByRole("button", { name: "Custom" }), show]) {
    const box = await button.boundingBox();
    expect(box!.x + box!.width).toBeLessThanOrEqual(PHONE.width);
  }
  await expectFitsPhone(page, "Analytics with chosen dates");
});

test("open hours and overdue clients with long names fit a phone", async ({ page }) => {
  const shop = await openDashboard(page);
  const customer = await createUser("customer");
  await addBooking(shop, customer.id, new Date(Date.now() - 60 * DAY_MS), {
    customer_name: "Averyveryverylongclientnamewithoutanyspaces Montgomery-Featherstonehaugh",
    customer_phone: "210-555-1001",
    status: "completed",
  });
  const contacted = await addBooking(shop, shop.owner.id, new Date(Date.now() - 70 * DAY_MS), {
    customer_name: "Anotherveryverylongclientnamewithoutanyspaces Cholmondeley-Warner",
    customer_phone: "210-555-1002",
    source: "walk_in",
    status: "completed",
  });
  const { error } = await admin.from("client_contacts").insert({
    shop_id: shop.id,
    booking_id: contacted.id,
    contacted_on: new Date(Date.now() - DAY_MS).toISOString().slice(0, 10),
  });
  expect(error).toBeNull();
  await page.goto("/owner/analytics");
  const overdue = page.getByRole("region", { name: "Overdue clients" });
  await expect(overdue).toContainText("Montgomery");
  await expect(overdue.getByRole("button", { name: /^Undo/ })).toBeVisible();
  await expectFitsPhone(page, "Analytics with an overdue client");
});
