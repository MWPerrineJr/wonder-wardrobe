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
    if (!isOwnFile && !isFont && request.url().startsWith("http")) requests.push(request.url());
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
    "Sales by provider",
    "How full each hour is",
    "Ratings",
    "Do new clients come back?",
  ]) {
    await expect(page.getByRole("heading", { name })).toBeVisible();
  }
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
  await page.getByRole("button", { name: "See the month" }).click();
  await says("In your own shop, this opens your sales by month.");
  await page.getByRole("button", { name: /^See all in Clients/ }).click();
  await says("In your own shop, this opens your clients.");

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

test("figures count up to the same amounts as without the tour", async ({ page }) => {
  await openWithoutTour(page);
  const figures = page.locator("[data-figure]");
  const amounts = await figures.allInnerTexts();
  expect(amounts.length).toBeGreaterThan(8);
  await page.goto("/demo");
  await expect(note(page)).toBeVisible({ timeout: 15_000 });
  await press(page, "Pause");
  for (const _ of TOUR_STEPS.slice(1)) await press(page, "Next");
  await expect.poll(() => figures.allInnerTexts()).toEqual(amounts);
});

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
