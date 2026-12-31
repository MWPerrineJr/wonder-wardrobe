import { randomUUID } from "node:crypto";

import type { Browser, Page } from "@playwright/test";

import {
  admin,
  callServerFn,
  createShopOnTrial,
  createUser,
  expect,
  fillSignIn,
  test,
  uniqueEmail,
  type TestShop,
} from "./helpers";

const FUNCTIONS = "/src/lib/booth-links.functions.ts";
const NOT_OWNER = "threw You don't own this shop.";
const DAY_MS = 24 * 60 * 60 * 1000;

async function addInvite(host: TestShop, expiresAt = new Date(Date.now() + DAY_MS)) {
  const { data, error } = await admin
    .from("booth_links")
    .insert({ host_shop_id: host.id, expires_at: expiresAt.toISOString() })
    .select("id, token")
    .single();
  if (error) throw new Error(error.message);
  return data;
}

async function addLink(host: TestShop, renter: TestShop) {
  const invite = await addInvite(host);
  const { error } = await admin
    .from("booth_links")
    .update({ renter_shop_id: renter.id, accepted_at: new Date().toISOString() })
    .eq("id", invite.id);
  if (error) throw new Error(error.message);
  return invite;
}

async function linksOf(host: TestShop) {
  const { data, error } = await admin
    .from("booth_links")
    .select("id, renter_shop_id")
    .eq("host_shop_id", host.id);
  if (error) throw new Error(error.message);
  return data;
}

async function openTeam(page: Page, shop: TestShop) {
  await page.goto("/auth?next=/owner");
  await fillSignIn(page, shop.owner.email);
  await page.getByRole("button", { name: "Skip tour" }).click();
  await page.getByRole("tab", { name: "Team" }).click();
  await expect(page.getByRole("heading", { name: "Booth renters" })).toBeVisible();
}

async function signedInPage(browser: Browser, email: string) {
  const page = await (await browser.newContext()).newPage();
  await page.goto("/auth?next=/account");
  await fillSignIn(page, email);
  await expect(page.getByRole("button", { name: "Delete my account" })).toBeVisible();
  return page;
}

test("an owner invites a renter, who accepts with their own shop, and either sees the link", async ({
  page,
  browser,
}) => {
  const host = await createShopOnTrial();
  const renter = await createShopOnTrial();
  await openTeam(page, host);
  await page.getByRole("radio", { name: "Rents a booth" }).check();
  await page.getByRole("button", { name: "Make an invite link" }).click();
  const address = await page.getByLabel("Invite link").inputValue();
  expect(address).toMatch(/\/booth-invite\/[0-9a-f-]{36}$/);

  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(address);
  await expect(
    visitor.getByRole("heading", { name: `${host.name} invited you to be listed on their page` }),
  ).toBeVisible();
  await visitor.getByRole("link", { name: "Sign in" }).click();
  await fillSignIn(visitor, renter.owner.email);
  await expect(visitor).toHaveURL(address);
  await visitor.getByRole("radio", { name: renter.name }).check();
  await visitor.getByRole("button", { name: "Accept" }).click();
  await expect(visitor.getByText(`${renter.name} is linked to ${host.name}`)).toBeVisible();
  expect(await linksOf(host)).toEqual([expect.objectContaining({ renter_shop_id: renter.id })]);

  await page.reload();
  await page.getByRole("tab", { name: "Team" }).click();
  await expect(page.getByText(renter.name)).toBeVisible();
  await expect(page.getByLabel("Invite link")).toHaveCount(0);

  await visitor.goto(address);
  await expect(visitor.getByText("This invite has already been used.")).toBeVisible();
  await expect(visitor.getByText(host.name)).toHaveCount(0);
});

test("someone new signs up from an invite, makes their shop and accepts", async ({ page }) => {
  const host = await createShopOnTrial();
  const { token } = await addInvite(host);
  const slug = `renter-${randomUUID().slice(0, 8)}`;

  await page.goto(`/booth-invite/${token}`);
  await page.getByRole("link", { name: "Create an account" }).click();
  await page.getByPlaceholder("Your name").fill("Rae Renter");
  await page.getByPlaceholder("you@example.com").fill(uniqueEmail("renter"));
  await page.getByPlaceholder("••••••••").fill("test-password-123");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(`/booth-invite/${token}`);
  await page.getByRole("link", { name: "Set up your shop" }).click();
  await page.getByPlaceholder("The Sharp Edge").fill("Rae's Chair");
  await page.getByPlaceholder("the-sharp-edge").fill(slug);
  await page.locator('button[type="submit"]').click();

  await expect(page).toHaveURL(`/booth-invite/${token}`);
  await page.getByRole("button", { name: "Accept" }).click();
  await expect(page.getByText(`Rae's Chair is linked to ${host.name}`)).toBeVisible();
  // No trial or plan yet, so it can't be listed.
  await expect(page.getByRole("link", { name: "Choose a plan" })).toBeVisible();
});

test("an invite that's expired, cancelled or guessed links nothing and names no shop", async ({
  page,
}) => {
  const host = await createShopOnTrial();
  const renter = await createShopOnTrial();
  const expired = await addInvite(host, new Date(Date.now() - DAY_MS));
  const cancelled = await addInvite(host);
  await admin.from("booth_links").delete().eq("id", cancelled.id);
  await page.goto("/auth?next=/account");
  await fillSignIn(page, renter.owner.email);
  await expect(page.getByRole("button", { name: "Delete my account" })).toBeVisible();

  for (const [token, message] of [
    [expired.token, "This invite has expired."],
    [cancelled.token, "This invite doesn't work."],
    [randomUUID(), "This invite doesn't work."],
  ] as const) {
    const outcome = await callServerFn(page, FUNCTIONS, "acceptBoothInvite", {
      token,
      shopId: renter.id,
    });
    expect(outcome).toContain(`threw ${message}`);
  }
  expect(await linksOf(host)).toEqual([expect.objectContaining({ renter_shop_id: null })]);

  await page.goto(`/booth-invite/${expired.token}`);
  await expect(page.getByText("This invite has expired.")).toBeVisible();
  await expect(page.getByText(host.name)).toHaveCount(0);
  await page.goto("/booth-invite/not-a-token");
  await expect(page.getByText("This invite doesn't work.")).toBeVisible();
});

test("only a shop's owner can list, invite, accept or end a link for it", async ({ browser }) => {
  const host = await createShopOnTrial();
  const renter = await createShopOnTrial();
  const link = await addLink(host, renter);
  const open = await addInvite(host);
  const stranger = await createShopOnTrial();
  const page = await signedInPage(browser, stranger.owner.email);
  const call = (name: string, data: unknown) => callServerFn(page, FUNCTIONS, name, data);

  expect(await call("listBoothLinks", { shopId: host.id })).toBe(NOT_OWNER);
  expect(await call("createBoothInvite", { shopId: host.id })).toBe(NOT_OWNER);
  expect(await call("acceptBoothInvite", { token: open.token, shopId: renter.id })).toBe(NOT_OWNER);
  expect(await call("removeBoothLink", { shopId: host.id, linkId: link.id })).toBe(NOT_OWNER);
  // Their own shop, someone else's link.
  await call("removeBoothLink", { shopId: stranger.id, linkId: link.id });
  expect(await linksOf(host)).toHaveLength(2);
});

test("a shop can't be linked to itself or twice to the same shop", async ({ browser }) => {
  const host = await createShopOnTrial();
  const renter = await createShopOnTrial();
  await addLink(host, renter);
  const { token } = await addInvite(host);

  const hostPage = await signedInPage(browser, host.owner.email);
  expect(
    await callServerFn(hostPage, FUNCTIONS, "acceptBoothInvite", { token, shopId: host.id }),
  ).toBe("threw This invite is from the same shop. Choose another one.");
  const renterPage = await signedInPage(browser, renter.owner.email);
  expect(
    await callServerFn(renterPage, FUNCTIONS, "acceptBoothInvite", { token, shopId: renter.id }),
  ).toBe("threw These two shops are already linked.");
});

test("a test shop and a real one can't be linked", async ({ browser }) => {
  const host = await createShopOnTrial();
  const renter = await createShopOnTrial();
  const { token } = await addInvite(host);
  const page = await signedInPage(browser, renter.owner.email);
  const accept = () =>
    callServerFn(page, FUNCTIONS, "acceptBoothInvite", { token, shopId: renter.id });
  const refused = "threw This test shop only opens in the preview.";

  await admin.from("shops").update({ is_test: true }).eq("id", renter.id);
  expect(await accept()).toBe(refused);
  for (const [name, data] of [
    ["listBoothLinks", { shopId: renter.id }],
    ["createBoothInvite", { shopId: renter.id }],
    ["removeBoothLink", { shopId: renter.id, linkId: randomUUID() }],
  ] as const) {
    expect(await callServerFn(page, FUNCTIONS, name, data)).toBe(refused);
  }

  await admin.from("shops").update({ is_test: false }).eq("id", renter.id);
  await admin.from("shops").update({ is_test: true }).eq("id", host.id);
  expect(await accept()).toContain("threw This invite doesn't work.");
  expect(await linksOf(host)).toEqual([expect.objectContaining({ renter_shop_id: null })]);
});

for (const side of ["host", "renter"] as const) {
  test(`the ${side} ends the link, and both shops stay`, async ({ page }) => {
    const host = await createShopOnTrial();
    const renter = await createShopOnTrial();
    await addLink(host, renter);
    const [shop, other] = side === "host" ? [host, renter] : [renter, host];
    await openTeam(page, shop);
    await page.getByRole("button", { name: `End link with ${other.name}` }).click();
    await page.getByRole("button", { name: "End link", exact: true }).click();
    await expect(page.getByText(other.name)).toHaveCount(0);

    expect(await linksOf(host)).toEqual([]);
    const { count } = await admin
      .from("shops")
      .select("id", { count: "exact", head: true })
      .in("id", [host.id, renter.id]);
    expect(count).toBe(2);
  });
}

test("an owner cancels an invite, and can't have more than 20 open", async ({ page }) => {
  const host = await createShopOnTrial();
  await addInvite(host);
  await openTeam(page, host);
  await page.getByRole("button", { name: "Cancel invite" }).click();
  await expect(page.getByLabel("Invite link")).toHaveCount(0);
  expect(await linksOf(host)).toEqual([]);

  // An expired one doesn't count.
  await addInvite(host, new Date(Date.now() - DAY_MS));
  await Promise.all(Array.from({ length: 19 }, () => addInvite(host)));
  const invite = () => callServerFn(page, FUNCTIONS, "createBoothInvite", { shopId: host.id });
  expect(await invite()).toContain("returned");
  expect(await invite()).toBe("threw You have 20 open invites. Cancel one before making another.");
});

test("a client can't accept an invite for a shop they don't own", async ({ browser }) => {
  const host = await createShopOnTrial();
  const { token } = await addInvite(host);
  const client = await createUser("customer");
  const page = await signedInPage(browser, client.email);
  expect(await callServerFn(page, FUNCTIONS, "acceptBoothInvite", { token, shopId: host.id })).toBe(
    NOT_OWNER,
  );
});

test("a shop's page lists its renters while their shops are live, with a way to book them", async ({
  page,
}) => {
  const host = await createShopOnTrial();
  const renter = await createShopOnTrial();
  const heading = page.getByRole("heading", { name: "Independent professionals here" });
  const book = page.getByRole("link", { name: `Book with ${renter.name}` });
  const openHost = async () => {
    await page.goto(`/shop/${host.slug}`);
    await expect(page.getByRole("heading", { level: 1, name: host.name })).toBeVisible();
  };
  const setPlan = async (status: string, endsAt: Date) => {
    const { error } = await admin
      .from("subscriptions")
      .update({ status, current_period_end: endsAt.toISOString() })
      .eq("shop_id", renter.id);
    if (error) throw new Error(error.message);
  };

  await test.step("an open invite lists nobody", async () => {
    await addInvite(host);
    await openHost();
    await expect(heading).toHaveCount(0);
  });

  await test.step("a linked renter is listed, on the host's page only", async () => {
    await addLink(host, renter);
    await openHost();
    await expect(heading).toBeVisible();
    await book.click();
    await expect(page).toHaveURL(`/shop/${renter.slug}`);
    await expect(page.getByRole("heading", { level: 1, name: renter.name })).toBeVisible();
    await expect(heading).toHaveCount(0);
  });

  await test.step("they leave the page when their shop goes offline, and come back", async () => {
    await setPlan("canceled", new Date(Date.now() - DAY_MS));
    await openHost();
    await expect(heading).toHaveCount(0);
    await setPlan("active", new Date(Date.now() + DAY_MS));
    await openHost();
    await expect(book).toBeVisible();
  });

  await test.step("a test shop is never listed on a real one's page", async () => {
    await admin.from("shops").update({ is_test: true }).eq("id", renter.id);
    await openHost();
    await expect(heading).toHaveCount(0);
  });
});
