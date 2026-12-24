import assert from "node:assert/strict";
import { test } from "node:test";

import { payoutAccountRequest } from "./payout-account.ts";

const shop = { id: "shop-1", name: "The Cut" };
const owner = { id: "owner-1", email: "owner@example.com" };

test("a shop's payout account can take cards and transfers, with the platform covering fees and losses", () => {
  assert.deepEqual(payoutAccountRequest(shop, owner), {
    display_name: "The Cut",
    contact_email: "owner@example.com",
    identity: { country: "US" },
    dashboard: "express",
    defaults: {
      responsibilities: { fees_collector: "application", losses_collector: "application" },
    },
    configuration: {
      merchant: { capabilities: { card_payments: { requested: true } } },
      recipient: {
        capabilities: { stripe_balance: { stripe_transfers: { requested: true } } },
      },
    },
    metadata: { shop_id: "shop-1", userId: "owner-1" },
  });
});

for (const email of [undefined, ""]) {
  test(`an owner with ${email === undefined ? "no" : "an empty"} email is told to add one`, () => {
    assert.throws(() => payoutAccountRequest(shop, { id: "owner-1", email }), {
      message: "Add an email address to your account before connecting payouts.",
    });
  });
}
