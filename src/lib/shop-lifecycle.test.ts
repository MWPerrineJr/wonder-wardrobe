import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { deletionDate, isShopDeletionEnabled, nextLifecycleAction } from "./shop-lifecycle.ts";

const now = new Date("2027-02-01T12:00:00Z");
const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString();
const offline = (days: number, extra: Partial<Parameters<typeof nextLifecycleAction>[0]> = {}) => ({
  isLive: false,
  offlineSince: daysAgo(days),
  offlineNoticeSentAt: daysAgo(days),
  deletionReminderSentAt: null,
  ...extra,
});

describe("nextLifecycleAction", () => {
  it("leaves live shops alone and restores ones that came back", () => {
    const live = {
      isLive: true,
      offlineSince: null,
      offlineNoticeSentAt: null,
      deletionReminderSentAt: null,
    };
    assert.equal(nextLifecycleAction(live, now), "none");
    assert.equal(nextLifecycleAction({ ...live, offlineSince: daysAgo(5) }, now), "restore");
  });

  it("marks a newly offline shop", () => {
    const fresh = {
      isLive: false,
      offlineSince: null,
      offlineNoticeSentAt: null,
      deletionReminderSentAt: null,
    };
    assert.equal(nextLifecycleAction(fresh, now), "mark_offline");
  });

  it("never deletes before the owner was emailed", () => {
    assert.equal(
      nextLifecycleAction(offline(40, { offlineNoticeSentAt: null }), now),
      "send_offline_notice",
    );
  });

  it("reminds 7 days before deletion, once", () => {
    assert.equal(nextLifecycleAction(offline(22), now), "none");
    assert.equal(nextLifecycleAction(offline(23), now), "send_reminder");
    assert.equal(
      nextLifecycleAction(offline(25, { deletionReminderSentAt: daysAgo(2) }), now),
      "none",
    );
  });

  it("deletes 30 days after going offline", () => {
    assert.equal(
      nextLifecycleAction(offline(29, { deletionReminderSentAt: daysAgo(6) }), now),
      "none",
    );
    assert.equal(
      nextLifecycleAction(offline(30, { deletionReminderSentAt: daysAgo(7) }), now),
      "delete",
    );
  });

  it("dates deletion 30 days after going offline", () => {
    assert.equal(deletionDate("2027-01-01T00:00:00Z").toISOString(), "2027-01-31T00:00:00.000Z");
  });
});

describe("isShopDeletionEnabled", () => {
  it("is on only for true", () => {
    assert.equal(isShopDeletionEnabled("true"), true);
    assert.equal(isShopDeletionEnabled(" TRUE "), true);
    assert.equal(isShopDeletionEnabled("1"), false);
    assert.equal(isShopDeletionEnabled(undefined), false);
  });
});
