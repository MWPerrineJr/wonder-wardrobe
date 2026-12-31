import type { Page } from "@playwright/test";

import { DEMO_PARTS, TOUR_STEPS } from "../../src/components/demo/demo-parts.ts";
import { expect, test } from "./helpers";

const PHONE = { width: 375, height: 812 };
const LAST_STOP = DEMO_PARTS.length;
const SIDEWAYS = { width: PHONE.height, height: PHONE.width };

/** Anything a real shop would use: the server's functions, the database, payments, email and AI. */
function watchForRealRequests(page: Page, appUrl: string): string[] {
  const requests: string[] = [];
  page.on("request", (request) => {
    const { pathname, hostname, origin } = new URL(request.url());
    const isOwnFile = origin === new URL(appUrl).origin && !pathname.startsWith("/_serverFn");
    const isFont = hostname.endsWith("googleapis.com") || hostname.endsWith("gstatic.com");
    // The cover of any shop without a picture of its own.
    const isPhoto = hostname === "lh3.googleusercontent.com" && request.resourceType() === "image";
    if (!isOwnFile && !isFont && !isPhoto && request.url().startsWith("http"))
      requests.push(request.url());
  });
  return requests;
}

const tour = (page: Page) => page.getByRole("dialog", { name: "Tour" });
const note = (page: Page) => page.getByTestId("tour-note");
const press = (page: Page, name: string) => tour(page).getByRole("button", { name }).click();
const money = (page: Page) => page.getByRole("heading", { name: "Money received" });

async function openWithoutTour(page: Page) {
  await page.goto("/demo?tour=off");
  await expect(money(page)).toBeVisible({ timeout: 15_000 });
}

test("a visitor who isn't signed in sees the sample shop's numbers, labelled as samples", async ({
  page,
}) => {
  await openWithoutTour(page);
  await expect(page.getByText("Sample data", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  for (const name of [
    "Fill the week",
    "Overdue clients",
    "What's driving your numbers",
    "Kept and lost appointments",
    "Sales by service",
    "How full each hour is",
    "Ratings",
    "Do new clients come back?",
  ]) {
    await expect(page.getByRole("heading", { name })).toBeVisible();
  }
  // One barber, so there is nobody to compare.
  await expect(page.getByRole("heading", { name: "Sales by provider" })).toHaveCount(0);
  await expect(page.getByText("A sample, written for this demo.")).toBeVisible();
  await expect(page.getByText(/couldn't load/)).toHaveCount(0);
  const trial = page.getByRole("link", { name: "Start your free trial" }).first();
  await expect(trial).toHaveAttribute("href", "/onboarding/owner");
});

test("nothing in the demo reaches a real service, whatever is clicked", async ({
  page,
  baseURL,
}) => {
  const requests = watchForRealRequests(page, baseURL!);
  await openWithoutTour(page);
  const says = (text: string) => expect(page.getByText(text).first()).toBeVisible();

  for (const period of ["7 days", "90 days", "12 months"]) {
    await page.getByRole("button", { name: period }).click();
    await expect(money(page)).toBeVisible();
  }
  await page.getByRole("button", { name: "Refresh insights" }).click();
  await says("This is a demo, so the sample stays as it is.");

  const toContact = page.getByRole("list", { name: "Clients to contact" });
  const name = await toContact.getByRole("listitem").first().locator("p").first().innerText();
  await toContact.getByRole("link", { name: "Text" }).first().click();
  await says("This is a demo, so no message was opened or sent.");
  await expect(toContact.getByText(name)).toHaveCount(0);
  await page.getByRole("button", { name: `Undo contacting ${name}` }).click();
  await expect(toContact.getByText(name)).toBeVisible();

  await expect(page.getByRole("button", { name: /billing/i })).toHaveCount(0);
  expect(new URL(page.url()).pathname).toBe("/demo");
  expect(requests).toEqual([]);
});

/** A Wednesday afternoon, so there are sales today, and the day isn't closed yet. */
const WEDNESDAY = new Date("2026-12-30T22:00:00Z");
const NOT_SAVED = "This is a demo, so nothing was saved.";

/** Opens a screen without the tour. `savesNothing` waits for the message, and for it to go again. */
async function openScreen(page: Page, part: string) {
  await page.clock.install({ time: WEDNESDAY });
  await page.goto(`/demo?tour=off#${part}`);
  const screen = page.locator(`#${part}`);
  await expect(screen.locator("[data-figure]").first()).toBeVisible({ timeout: 15_000 });
  return {
    screen,
    click: (name: string) => screen.getByRole("button", { name, exact: true }).first().click(),
    dialog: page.getByRole("dialog"),
    savesNothing: async () => {
      await expect(page.getByText(NOT_SAVED)).toHaveCount(1);
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await page.clock.runFor(10_000);
      await expect(page.getByText(NOT_SAVED)).toHaveCount(0);
    },
  };
}

test("on Sales, a visitor can try every button, and nothing is saved or sent", async ({
  page,
  baseURL,
}) => {
  const requests = watchForRealRequests(page, baseURL!);
  const { screen, click, dialog, savesNothing } = await openScreen(page, "sales");
  await expect(screen.getByLabel("Day", { exact: true })).toHaveValue("2026-12-29");
  await expect(screen.getByText(/^Closed at Dec 29/)).toBeVisible();
  const received = await screen.getByTestId("received").innerText();

  await click("New sale");
  await dialog.getByLabel("Add service").selectOption({ label: "Haircut ($32.00)" });
  await dialog.getByRole("button", { name: "Cash", exact: true }).click();
  await dialog.getByRole("button", { name: "Finish sale: $32.00" }).click();
  await savesNothing();

  await click("Refund");
  await dialog.getByRole("checkbox").first().check();
  await dialog.getByRole("button", { name: /^Refund \$/ }).click();
  await savesNothing();

  await screen.getByLabel("Cash counted ($)").fill("400");
  await click("Close again");
  await savesNothing();
  await expect(screen.getByTestId("received")).toHaveText(received);

  await click("Next day");
  await expect(screen.getByLabel("Day", { exact: true })).toHaveValue("2026-12-30");
  await click("Void");
  await dialog.getByRole("button", { name: "Void sale" }).click();
  await savesNothing();

  const download = page.waitForEvent("download");
  await click("Download sales");
  expect((await download).suggestedFilename()).toMatch(/^sample-.*\.csv$/);
  await expect(page.getByText("This is a demo, so the file has made-up numbers.")).toBeVisible();
  expect(requests).toEqual([]);
});

test("on Profit, a visitor can look back and try every button, and nothing is saved", async ({
  page,
  baseURL,
}) => {
  const requests = watchForRealRequests(page, baseURL!);
  const { screen, dialog, savesNothing } = await openScreen(page, "profit");
  const month = screen.getByTestId("month-totals");
  await expect(month).toContainText("December 2026");
  const profit = await month.locator("[data-figure]").allInnerTexts();
  await month.getByRole("button", { name: "Previous month" }).click();
  await expect(month).toContainText("November 2026");
  await expect.poll(() => month.locator("[data-figure]").allInnerTexts()).not.toEqual(profit);

  const form = screen.locator("form");
  await form.getByLabel("Amount ($)").fill("40");
  await form.getByLabel("Category").selectOption({ label: "Supplies" });
  await form.getByRole("button", { name: "Add expense" }).click();
  await savesNothing();
  await form.getByLabel("Repeats every month").check();
  await form.getByRole("button", { name: "Add expense" }).click();
  await savesNothing();

  const press = async (open: string, confirm: string) => {
    await screen.getByRole("button", { name: open, exact: true }).first().click();
    await dialog.getByRole("button", { name: confirm }).click();
    await savesNothing();
  };
  await press("Edit", "Save changes");
  await press("Delete", "Delete expense");
  await press("Change", "Save changes");
  await press("Stop", "Stop repeating");

  const download = page.waitForEvent("download");
  await screen.getByRole("button", { name: "Download for your accountant" }).click();
  expect((await download).suggestedFilename()).toBe("sample-accountant-records.csv");
  expect(requests).toEqual([]);
});

test("on Clients, a visitor can find someone and see their history, and nothing is saved", async ({
  page,
  baseURL,
}) => {
  const requests = watchForRealRequests(page, baseURL!);
  const { screen, dialog, savesNothing } = await openScreen(page, "clients");
  const rows = screen.locator("tbody tr");
  const all = await rows.count();
  await screen.getByRole("button", { name: "Needs a recall" }).click();
  await expect.poll(() => rows.count()).toBeLessThan(all);
  await screen.getByRole("button", { name: "all", exact: true }).click();
  const withAccount = rows.filter({ has: page.getByRole("link", { name: "Email" }) }).first();
  const name = await withAccount.getByRole("button").innerText();
  await screen.getByLabel("Search clients").fill(name);
  await expect(rows.first()).toContainText(name);

  await withAccount.getByRole("button").click();
  await expect(dialog.getByRole("heading", { name })).toBeVisible();
  await expect(dialog.getByText("Completed").first()).toBeVisible();
  await dialog.getByRole("textbox").fill("Likes tea");
  await dialog.getByRole("button", { name: "Add note" }).click();
  await savesNothing();
  await withAccount.getByRole("button").click();
  await dialog.getByRole("button", { name: "Delete" }).click();
  await savesNothing();

  await withAccount.getByRole("link", { name: "Text" }).click();
  await expect(page.getByText("This is a demo, so no message was opened or sent.")).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/demo");
  expect(requests).toEqual([]);
});

test("a visitor can book like a client, up to the confirmation, and nothing is booked", async ({
  page,
  baseURL,
}) => {
  const requests = watchForRealRequests(page, baseURL!);
  await page.clock.install({ time: WEDNESDAY });
  await page.goto("/demo?tour=off#booking");
  const booking = page.locator("#booking");
  const times = booking.getByRole("button", { name: /^\d+:\d\d [AP]M$/ });
  await expect(times.first()).toBeVisible({ timeout: 15_000 });
  await expect(booking.locator("input[type=date]")).toHaveValue("2026-12-31");
  await expect(booking.getByRole("link", { name: /sign in/i })).toHaveCount(0);

  await expect(booking.getByText("With Marcus Bell")).toBeVisible();
  await booking.getByRole("button", { name: /^Haircut 30 mins/ }).click();
  await booking.locator("input[type=date]").fill("2027-01-03");
  await expect(booking.getByText("The shop is closed on this day.")).toBeVisible();
  await booking.locator("input[type=date]").fill("2027-01-02");
  await times.first().click();
  await booking.getByPlaceholder("John Doe").fill("Ana Visitor");
  await booking.getByPlaceholder("(555) 000-0000").fill("(210) 555-0100");
  await expect(booking.getByText(/^This is a demo: nothing is booked or charged/)).toBeVisible();
  await booking.getByRole("button", { name: "Pay $8 & book" }).click();

  await expect(booking.getByRole("heading", { name: "Booking confirmed" })).toBeInViewport();
  await expect(
    booking.getByText("This is a demo, so nothing was booked or charged."),
  ).toBeInViewport();
  await expect(booking.getByText(/^Marcus Bell • \$32/)).toBeVisible();
  await booking.getByRole("button", { name: "View my bookings" }).click();
  await expect(page.getByText("In your own shop, this opens the client's bookings.")).toBeVisible();
  await booking.getByRole("button", { name: "Add to calendar" }).click();
  await expect(
    page.getByText("In your own shop, this opens the client's own calendar."),
  ).toBeVisible();
  await booking.getByRole("button", { name: "Book another" }).click();
  await expect(times.first()).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/demo");
  expect(requests).toEqual([]);
});

test("a visitor can answer the survey like a client, and nothing is sent", async ({
  page,
  baseURL,
}) => {
  const requests = watchForRealRequests(page, baseURL!);
  await page.goto("/demo?tour=off#survey");
  const survey = page.locator("#survey");
  await expect(survey.getByText(/how was your visit to The Sample Chair\?$/)).toBeVisible({
    timeout: 15_000,
  });
  await survey.getByRole("button", { name: "5 stars" }).click();
  await survey.getByRole("textbox").fill("Great cut, thank you");
  await survey.getByRole("button", { name: "Send feedback" }).click();
  await expect(survey.getByRole("heading", { name: "Thank you!" })).toBeVisible();
  await expect(survey.getByText(/^This is a demo, so nothing was sent/)).toBeVisible();
  await survey.getByRole("button", { name: "Review on Google" }).click();
  await expect(page.getByText("In your own shop, this opens your Google reviews.")).toBeVisible();
  expect(requests).toEqual([]);
});

test("links between the screens open the demo's own, also the second time", async ({ page }) => {
  await openWithoutTour(page);
  const menu = page.getByRole("navigation", { name: "Demo" });
  for (const _ of ["first", "second"]) {
    await page.getByRole("link", { name: "See the month" }).click();
    await expect(page.getByTestId("month-totals")).toBeInViewport();
    await menu.getByRole("link", { name: "Money" }).click();
    await expect(money(page)).toBeVisible();
  }
  await page.getByRole("link", { name: /^See all in Clients/ }).click();
  await expect(page.getByLabel("Search clients")).toBeInViewport();
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect(page.locator("#clients")).not.toBeInViewport();
  await menu.getByRole("link", { name: "Clients", exact: true }).click();
  await expect(page.getByLabel("Search clients")).toBeInViewport();
});

test("a menu link followed twice, while the page still moves, gets there", async ({ page }) => {
  await page.goto("/demo?tour=off#clients");
  await expect(page.getByLabel("Search clients")).toBeInViewport({ timeout: 15_000 });
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect(page.locator("#clients")).not.toBeInViewport();
  await page
    .getByRole("navigation", { name: "Demo" })
    .getByRole("link", { name: "Clients", exact: true })
    .evaluate(async (link: HTMLAnchorElement) => {
      const startedAt = window.scrollY;
      link.click();
      while (window.scrollY === startedAt) await new Promise(requestAnimationFrame);
      link.click();
    });
  await expect(page.getByLabel("Search clients")).toBeInViewport();
});

test("ending the tour leaves the page on the screen it was at", async ({ page }) => {
  await page.goto("/demo#profit");
  await expect(note(page)).toBeVisible({ timeout: 15_000 });
  await press(page, "Skip");
  await expect(page.getByTestId("month-totals")).toBeVisible();
  await expect(tour(page)).toHaveCount(0);
});

test("the tour starts by itself, can be finished, and stays away until it's asked for", async ({
  page,
}) => {
  await page.goto("/demo");
  await expect(note(page)).toHaveText(TOUR_STEPS[0]!.text, { timeout: 15_000 });
  await expect(tour(page)).toContainText(`1 of ${LAST_STOP}`);
  await press(page, "Pause");
  await press(page, "Next");
  await expect(note(page)).toHaveText(TOUR_STEPS[1]!.text);
  await press(page, "Back");
  await expect(note(page)).toHaveText(TOUR_STEPS[0]!.text);
  for (const _ of TOUR_STEPS.slice(1)) await press(page, "Next");
  await expect(tour(page)).toContainText(`${LAST_STOP} of ${LAST_STOP}`);
  await expect(tour(page).getByRole("link", { name: "Start your free trial" })).toBeVisible();
  await press(page, "Look around");
  await expect(tour(page)).toHaveCount(0);
  await expect(note(page)).toHaveCount(0);

  await page.reload();
  await expect(money(page)).toBeVisible({ timeout: 15_000 });
  await expect(tour(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Take the tour" }).click();
  await expect(tour(page)).toContainText(`1 of ${LAST_STOP}`);
});

test("the tour plays by itself to the end, and stops there", async ({ page }) => {
  await page.clock.install();
  await page.goto("/demo");
  for (const { text } of TOUR_STEPS) {
    await expect(async () => {
      await page.clock.runFor(500);
      await expect(note(page)).toHaveText(text, { timeout: 100 });
    }).toPass({ timeout: 20_000, intervals: [10] });
  }
  await page.clock.runFor(30_000);
  await expect(note(page)).toHaveText(TOUR_STEPS.at(-1)!.text);
  await expect(tour(page).getByRole("link", { name: "Start your free trial" })).toBeVisible();
});

for (const { name, touch } of [
  { name: "Pause", touch: (page: Page) => press(page, "Pause") },
  { name: "scrolling", touch: (page: Page) => page.mouse.wheel(0, 300) },
  { name: "a click on the page", touch: (page: Page) => money(page).click() },
  { name: "a key that scrolls", touch: (page: Page) => page.keyboard.press("PageDown") },
]) {
  test(`the tour waits after ${name}, and goes on with Play`, async ({ page }) => {
    await page.clock.install();
    await page.goto("/demo#money");
    await expect(tour(page).getByRole("button", { name: "Pause" })).toBeVisible({
      timeout: 15_000,
    });
    await page.clock.runFor(1_000);
    await touch(page);
    await expect(tour(page).getByRole("button", { name: "Play" })).toBeVisible();
    await page.clock.runFor(60_000);
    await expect(note(page)).toHaveText(TOUR_STEPS[0]!.text);
    await press(page, "Play");
    await page.clock.runFor(10_000);
    await expect(note(page)).not.toHaveText(TOUR_STEPS[0]!.text);
  });
}

test("the bars grow and the figures count up when the tour reaches them", async ({ page }) => {
  await page.goto("/demo");
  await expect(note(page)).toBeVisible({ timeout: 15_000 });
  await press(page, "Pause");
  await press(page, "Next");
  const figure = page.locator("#totals [data-figure]").first();
  const amount = await figure.innerText();
  await press(page, "Next");
  // Watched from inside the page: it's over in about a second.
  const seen = await figure.evaluate(async (element) => {
    const texts = new Set<string>();
    for (const end = performance.now() + 2_000; performance.now() < end;) {
      texts.add(element.textContent);
      await new Promise(requestAnimationFrame);
    }
    return [...texts];
  });
  expect(seen).toContain("$0");
  expect(seen.length).toBeGreaterThan(5);
  expect(seen.at(-1)).toBe(amount);

  await press(page, "Next");
  const names = await page.evaluate(() =>
    document.getAnimations().map((a) => (a instanceof CSSAnimation ? a.animationName : "")),
  );
  expect(names).toContain("tour-grow-up");
  expect(names).toContain("tour-grow-across");
});

for (const screen of ["analytics", "sales", "profit", "clients"]) {
  test(`figures on ${screen} count up to the same amounts as without the tour`, async ({
    page,
  }) => {
    const steps = TOUR_STEPS.filter(({ part }) => part.screen === screen);
    const first = steps[0]!.part.id;
    const figures = page.locator("[data-figure]");
    await page.goto(`/demo?tour=off#${first}`);
    await expect(figures.first()).toBeVisible({ timeout: 15_000 });
    // The first figures show while others still load.
    await expect(page.getByText(/^Loading/)).toHaveCount(0, { timeout: 15_000 });
    const amounts = await figures.allInnerTexts();
    expect(amounts.length).toBeGreaterThan(0);
    await page.goto(`/demo#${first}`);
    await expect(note(page)).toHaveText(steps[0]!.text, { timeout: 15_000 });
    await press(page, "Pause");
    for (const _ of steps.slice(1)) await press(page, "Next");
    await expect.poll(() => figures.allInnerTexts()).toEqual(amounts);
  });
}

test("the tour works with the keyboard, and Escape skips it", async ({ page }) => {
  await page.goto("/demo");
  await expect(tour(page)).toBeFocused({ timeout: 15_000 });
  await page.keyboard.press("Tab");
  await expect(tour(page).getByRole("button", { name: "Pause" })).toBeFocused();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await expect(tour(page).getByRole("button", { name: "Next" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(note(page)).toHaveText(TOUR_STEPS[1]!.text);
  await expect(tour(page).getByRole("button", { name: "Next" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(tour(page)).toHaveCount(0);
});

test("with motion turned off on the device, nothing plays or moves by itself", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.clock.install();
  await page.goto("/demo");
  await expect(note(page)).toHaveText(TOUR_STEPS[0]!.text, { timeout: 15_000 });
  await expect(tour(page).getByRole("button", { name: "Play" })).toHaveCount(0);
  await expect(tour(page).getByRole("button", { name: "Pause" })).toHaveCount(0);
  await page.clock.runFor(60_000);
  await expect(note(page)).toHaveText(TOUR_STEPS[0]!.text);
  await press(page, "Next");
  await expect(note(page)).toHaveText(TOUR_STEPS[1]!.text);
  const moving = await page.evaluate(
    () => document.getAnimations().filter((a) => a.playState === "running").length,
  );
  expect(moving).toBe(0);
});

test("the tour goes on when the chosen dates leave out a part, and starts again with every part", async ({
  page,
}) => {
  const briefing = page.locator(TOUR_STEPS[1]!.at);
  await page.clock.install();
  await page.goto("/demo");
  await expect(note(page)).toBeVisible({ timeout: 15_000 });
  await page.getByRole("button", { name: "Custom" }).click();
  await page.getByRole("button", { name: "Show" }).click();
  await expect(briefing).toHaveCount(0);
  await press(page, "Play");
  await expect(async () => {
    await page.clock.runFor(500);
    await expect(note(page)).toHaveText(TOUR_STEPS[2]!.text, { timeout: 100 });
    await expect(note(page)).toBeVisible({ timeout: 100 });
  }).toPass({ timeout: 20_000, intervals: [10] });
  await page.getByRole("button", { name: "Take the tour" }).click();
  await expect(note(page)).toHaveText(TOUR_STEPS[0]!.text);
  await expect(briefing).toBeVisible();
});

test("a downloaded file says it's a sample", async ({ page }) => {
  await openWithoutTour(page);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download these numbers" }).click();
  expect((await download).suggestedFilename()).toMatch(/^sample-analytics-.*\.csv$/);
  await expect(page.getByText("This is a demo, so the file has made-up numbers.")).toBeVisible();
});

test("a menu link during the tour takes the tour to that part", async ({ page }) => {
  await page.goto("/demo");
  await expect(note(page)).toBeVisible({ timeout: 15_000 });
  await page
    .getByRole("navigation", { name: "Demo" })
    .getByRole("link", { name: "Ratings" })
    .click();
  await expect(tour(page)).toContainText(`5 of ${LAST_STOP}`);
  await expect(page.locator("#ratings")).toBeInViewport();
});

test("without the tour, a link opens the part it names", async ({ page }) => {
  await page.goto("/demo?tour=off#hours");
  await expect(page.locator("#hours")).toBeInViewport({ timeout: 15_000 });
  await expect(tour(page)).toHaveCount(0);
  await page.getByRole("navigation", { name: "Demo" }).getByRole("link", { name: "Money" }).click();
  await expect(page).toHaveURL(/\/demo\?tour=off#money$/);
  await expect(page.locator("#money")).toBeInViewport();
});

for (const { name, viewport } of [
  { name: "a computer", viewport: { width: 1280, height: 800 } },
  { name: "a phone held upright", viewport: PHONE },
  { name: "a phone held sideways", viewport: SIDEWAYS },
]) {
  test(`every note fits ${name}, beside what it explains`, async ({ page }) => {
    await page.setViewportSize(viewport);
    // Without motion, the page is where it will be as soon as the note changes.
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/demo");
    await expect(note(page)).toBeVisible({ timeout: 15_000 });
    await expect(page.locator("#client-return table")).toBeVisible();
    await page.addStyleTag({
      content: ".material-symbols-outlined { display: inline-block; width: 1em; overflow: hidden }",
    });
    const bar = (await page.locator("#demo-bar").boundingBox())!;
    for (const [i, step] of TOUR_STEPS.entries()) {
      if (i > 0) await press(page, "Next");
      await expect(note(page)).toHaveText(step.text);
      await expect(page.locator(step.at).first()).toBeInViewport();
      const controls = (await tour(page).boundingBox())!;
      const box = (await note(page).boundingBox())!;
      expect(box.x, step.text).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, step.text).toBeLessThanOrEqual(viewport.width);
      expect(box.y, step.text).toBeGreaterThanOrEqual(i === 0 ? 0 : bar.height);
      expect(box.y + box.height, step.text).toBeLessThanOrEqual(controls.y);
      expect(controls.height).toBeLessThan(viewport.height * 0.3);
    }
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(width).toBeLessThanOrEqual(viewport.width);
  });
}

test("the demo opens within 3 seconds on a slow phone", async ({ page }) => {
  await page.setViewportSize(PHONE);
  // Once first: the test server only prepares the files when they're asked for.
  await openWithoutTour(page);
  const devtools = await page.context().newCDPSession(page);
  await devtools.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  const calculated = await page.evaluate(async () => {
    const started = performance.now();
    const path = "/src/lib/demo-answers.ts";
    const { sampleAnswers } = await import(/* @vite-ignore */ path);
    const answers = sampleAnswers(new Date());
    answers.analytics({ days: 30 });
    answers.fillWeek();
    answers.monthTotals();
    answers.clientReturn();
    answers.daySales(answers.startAt.date);
    answers.monthExpenses();
    answers.clients();
    answers.openSlots({ serviceId: "service-1", date: answers.startAt.date });
    return performance.now() - started;
  });
  expect(calculated).toBeLessThan(3_000);
});

test("the embedded demo links to the sample shop, not to a real one", async ({ page }) => {
  await page.goto("/demo/embed");
  await expect(page.getByRole("link", { name: "See a sample shop" })).toHaveAttribute(
    "href",
    "/demo",
  );
  await expect(page.getByRole("link", { name: "Try a live booking page" })).toHaveCount(0);
});
