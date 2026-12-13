import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  blocksAccountDeletion,
  isDeletionConfirmed,
  type AccountBooking,
} from "./account-deletion.ts";

const now = new Date("2026-12-12T12:00:00Z");
const ownShop = "shop-own";
const owned = new Set([ownShop]);
const booking = (o: Partial<AccountBooking>): AccountBooking => ({
  shop_id: "shop-other",
  status: "confirmed",
  ends_at: "2026-12-20T16:00:00Z",
  hold_expires_at: null,
  source: "online",
  ...o,
});

describe("blocksAccountDeletion", () => {
  it("blocks on an upcoming appointment at another shop", () => {
    assert.equal(blocksAccountDeletion(booking({}), owned, now), true);
    assert.equal(blocksAccountDeletion(booking({ status: "pending" }), owned, now), true);
  });

  it("ignores past, cancelled and finished appointments", () => {
    assert.equal(
      blocksAccountDeletion(booking({ ends_at: "2026-12-01T16:00:00Z" }), owned, now),
      false,
    );
    assert.equal(blocksAccountDeletion(booking({ status: "cancelled" }), owned, now), false);
    assert.equal(blocksAccountDeletion(booking({ status: "completed" }), owned, now), false);
  });

  it("ignores the user's own shop, walk-ins and expired checkout holds", () => {
    assert.equal(blocksAccountDeletion(booking({ shop_id: ownShop }), owned, now), false);
    assert.equal(blocksAccountDeletion(booking({ source: "walk_in" }), owned, now), false);
    assert.equal(
      blocksAccountDeletion(
        booking({ status: "pending", hold_expires_at: "2026-12-12T11:00:00Z" }),
        owned,
        now,
      ),
      false,
    );
  });
});

describe("isDeletionConfirmed", () => {
  it("needs the exact word, ignoring surrounding spaces", () => {
    assert.equal(isDeletionConfirmed(" DELETE "), true);
    assert.equal(isDeletionConfirmed("delete"), false);
    assert.equal(isDeletionConfirmed(""), false);
  });
});
