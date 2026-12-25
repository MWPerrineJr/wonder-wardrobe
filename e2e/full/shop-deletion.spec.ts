import { randomUUID } from "node:crypto";

import type { Page } from "@playwright/test";

import { admin, createShopOnTrial, createUser, expect, fillSignIn, test } from "./helpers";
import { stripeCalls, type TestShop } from "./helpers";

const SECONDS_PER_DAY = 24 * 60 * 60;

/** Supabase returns errors instead of throwing; a test should stop on one. */
function dataOrThrow<T>(result: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (result.error || !result.data) throw new Error(result.error?.message ?? "No row returned");
  return result.data;
}

/** A booking, its survey, feedback and a photo, as a shop in use has. */
async function addShopHistory(shop: TestShop) {
  const customer = await createUser("customer");
  const service = dataOrThrow(
    await admin.from("services").select("id").eq("shop_id", shop.id).single(),
  );
  const provider = dataOrThrow(
    await admin.from("providers").select("id").eq("shop_id", shop.id).single(),
  );
  const startsAt = new Date(Date.now() + SECONDS_PER_DAY * 1000);
  const booking = dataOrThrow(
    await admin
      .from("bookings")
      .insert({
        shop_id: shop.id,
        service_id: service.id,
        provider_id: provider.id,
        customer_id: customer.id,
        customer_name: "Test Customer",
        starts_at: startsAt.toISOString(),
        ends_at: new Date(startsAt.getTime() + 30 * 60 * 1000).toISOString(),
        status: "confirmed",
        price_cents: 4000,
      })
      .select("id")
      .single(),
  );
  const feedback = dataOrThrow(
    await admin
      .from("customer_feedback")
      .insert({ shop_id: shop.id, source: "direct_survey", rating: 5 })
      .select("id")
      .single(),
  );
  dataOrThrow(
    await admin
      .from("survey_invites")
      .insert({
        shop_id: shop.id,
        booking_id: booking.id,
        provider_id: provider.id,
        feedback_id: feedback.id,
        customer_email: customer.email,
      })
      .select("id"),
  );
  dataOrThrow(
    await admin.rpc("record_sale", {
      p_shop_id: shop.id,
      p_request_id: randomUUID(),
      p_booking_id: booking.id,
      p_sale: {
        subtotal_cents: 4000,
        discount_cents: 0,
        cash_discount_cents: 0,
        tax_cents: 0,
        tax_rate_thousandths: 0,
        tip_cents: 0,
        total_cents: 4000,
        deposit_cents: 0,
        due_cents: 4000,
      },
      p_items: [
        {
          kind: "service",
          name: "Test Cut",
          unit_price_cents: 4000,
          quantity: 1,
          discount_cents: 0,
          tax_cents: 0,
          total_cents: 4000,
        },
      ],
      p_payments: [{ method: "cash", amount_cents: 4000 }],
    }),
  );
  dataOrThrow(
    await admin.storage
      .from("shop-images")
      .upload(`${shop.id}/portfolio/cut.png`, Buffer.from("photo"), { contentType: "image/png" }),
  );
}

/** The setup tour covers the dashboard on an owner's first visit. */
async function closeTour(page: Page) {
  // Away from the centre, where the tour's own card sits on top of the backdrop.
  await page.getByRole("button", { name: "Close tour" }).click({ position: { x: 5, y: 5 } });
}

async function confirmDeletion(page: Page, shop: TestShop) {
  await page.getByRole("button", { name: "Delete shop" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog.getByText(shop.name)).toBeVisible();
  await dialog.getByRole("button", { name: "Delete shop" }).click();
  await expect(page.getByText("Shop deleted.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "You don't have a shop yet" })).toBeVisible();
}

async function expectShopGone(shop: TestShop) {
  const { data: rows } = await admin.from("shops").select("id").eq("id", shop.id);
  expect(rows).toEqual([]);
  const { data: photos } = await admin.storage.from("shop-images").list(shop.id);
  expect(photos).toEqual([]);
}

function cancellations(shop: TestShop) {
  return stripeCalls(
    (c) => c.method === "DELETE" && c.path === `subscriptions/${shop.subscriptionId}`,
  );
}

for (const tab of ["Overview", "Shop details"]) {
  test(`an owner deletes a shop with history from the ${tab} tab`, async ({ page }) => {
    const shop = await createShopOnTrial();
    await addShopHistory(shop);

    await page.goto("/owner");
    await fillSignIn(page, shop.owner.email);
    await closeTour(page);
    await page.getByRole("tab", { name: tab }).click();
    await confirmDeletion(page, shop);

    await expectShopGone(shop);
    expect(cancellations(shop)).toHaveLength(1);
  });
}

test("an owner deletes a shop that is offline", async ({ page }) => {
  const shop = await createShopOnTrial();
  await admin.from("subscriptions").delete().eq("shop_id", shop.id);

  await page.goto("/owner");
  await fillSignIn(page, shop.owner.email);
  await expect(page.getByRole("heading", { name: "Your shop is offline" })).toBeVisible();
  await closeTour(page);
  await confirmDeletion(page, shop);

  await expectShopGone(shop);
});
