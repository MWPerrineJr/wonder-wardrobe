import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { TRIAL_DAYS } from "./trial.ts";
import {
  shouldRecordTrialEvent,
  signupTrialEndsAt,
  checkoutTrialEnd,
  stripeTrialEndFromSignup,
  trialEventForPlanState,
} from "./trial-events.ts";

const SECONDS_PER_DAY = 24 * 60 * 60;

describe("signupTrialEndsAt", () => {
  it("adds exactly the trial length to the signup date", () => {
    const start = "2026-01-01T00:00:00.000Z";
    const end = new Date(signupTrialEndsAt(start)).getTime();
    assert.equal(end - new Date(start).getTime(), TRIAL_DAYS * 24 * 60 * 60 * 1000);
  });

  it("accepts a Date and returns an ISO string", () => {
    const value = signupTrialEndsAt(new Date("2026-06-15T12:00:00.000Z"));
    assert.match(value, /^\d{4}-\d{2}-\d{2}T/);
  });
});

describe("stripeTrialEndFromSignup", () => {
  it("gives the full window and the extra day when the shop signed up today", () => {
    const now = new Date("2026-01-01T00:00:00.000Z");
    const anchor = stripeTrialEndFromSignup(now.toISOString(), now);
    assert.ok(anchor.trialEndUnix !== null);
    assert.equal(
      anchor.trialEndUnix,
      Math.floor(new Date("2026-02-01T00:00:00.000Z").getTime() / 1000),
    );
    assert.equal("daysLeft" in anchor ? anchor.daysLeft : null, TRIAL_DAYS);
  });

  it("leaves Stripe, which rounds down, showing the same days as our page", () => {
    const signedUpAt = "2026-01-01T00:00:00.000Z";
    for (const checkoutAt of [
      "2026-01-01T00:05:00.000Z",
      "2026-01-01T23:00:00.000Z",
      "2026-01-11T15:30:00.000Z",
      "2026-01-28T12:00:00.000Z",
    ]) {
      const now = new Date(checkoutAt);
      const anchor = stripeTrialEndFromSignup(signedUpAt, now);
      assert.ok(anchor.trialEndUnix !== null);
      const stripeDays = Math.floor((anchor.trialEndUnix - now.getTime() / 1000) / SECONDS_PER_DAY);
      assert.equal(stripeDays, anchor.daysLeft, `checkout at ${checkoutAt}`);
    }
  });

  it("counts from signup, not from checkout day", () => {
    const anchor = stripeTrialEndFromSignup(
      "2026-01-01T00:00:00.000Z",
      new Date("2026-01-11T00:00:00.000Z"),
    );
    assert.equal("daysLeft" in anchor ? anchor.daysLeft : null, TRIAL_DAYS - 10);
  });

  it("gives no trial once the window has elapsed", () => {
    const anchor = stripeTrialEndFromSignup(
      "2026-01-01T00:00:00.000Z",
      new Date("2026-05-01T00:00:00.000Z"),
    );
    assert.equal(anchor.trialEndUnix, null);
  });

  it("stretches the last hours to Stripe's 48-hour minimum instead of charging early", () => {
    const now = new Date("2026-01-30T00:00:00.000Z");
    const anchor = stripeTrialEndFromSignup("2026-01-01T00:00:00.000Z", now);
    assert.ok(anchor.trialEndUnix !== null);
    const hoursAway = (anchor.trialEndUnix * 1000 - now.getTime()) / (60 * 60 * 1000);
    assert.ok(hoursAway > 48 && hoursAway <= 49, `trial ends ${hoursAway} hours from now`);
    // The owner is told what was left of their own trial, never more.
    assert.equal(anchor.daysLeft, 1);
  });

  it("gives no trial at the moment the window ends, or with no signup date", () => {
    const end = new Date("2026-01-31T00:00:00.000Z");
    assert.equal(stripeTrialEndFromSignup("2026-01-01T00:00:00.000Z", end).trialEndUnix, null);
    assert.equal(stripeTrialEndFromSignup(null).trialEndUnix, null);
  });
});

describe("trialEventForPlanState", () => {
  it("maps billing states onto history events", () => {
    assert.equal(trialEventForPlanState("trialing"), "stripe_trial_started");
    assert.equal(trialEventForPlanState("active"), "converted_paid");
    assert.equal(trialEventForPlanState("past_due"), "past_due");
    assert.equal(trialEventForPlanState("canceled"), "canceled");
    assert.equal(trialEventForPlanState("lifetime"), "lifetime");
  });

  it("has no event for a shop with no plan", () => {
    assert.equal(trialEventForPlanState("none"), null);
    assert.equal(trialEventForPlanState("whatever"), null);
  });
});

describe("shouldRecordTrialEvent", () => {
  it("records the first transition into a state", () => {
    assert.equal(shouldRecordTrialEvent("none", "trialing"), true);
    assert.equal(shouldRecordTrialEvent("trialing", "active"), true);
  });

  it("skips webhook replays of the same state", () => {
    assert.equal(shouldRecordTrialEvent("active", "active"), false);
    assert.equal(shouldRecordTrialEvent("trialing", "trialing"), false);
  });

  it("skips states with no history event", () => {
    assert.equal(shouldRecordTrialEvent("active", "none"), false);
  });

  it("records when there is no previous row", () => {
    assert.equal(shouldRecordTrialEvent(null, "trialing"), true);
    assert.equal(shouldRecordTrialEvent(undefined, "active"), true);
  });
});

describe("checkoutTrialEnd", () => {
  const now = new Date("2027-01-01T00:00:00Z");
  const longAgo = "2026-01-01T00:00:00Z";
  const inTenDays = "2027-01-11T00:00:00Z";

  it("uses the free window for an old shop whose signup trial is gone", () => {
    const anchor = checkoutTrialEnd(longAgo, inTenDays, now);
    assert.equal(anchor.trialEndUnix, Date.parse(inTenDays) / 1000 + SECONDS_PER_DAY);
  });

  it("keeps the signup trial when it ends after the free window", () => {
    const recent = "2026-12-20T00:00:00Z";
    const anchor = checkoutTrialEnd(recent, inTenDays, now);
    assert.equal(anchor.trialEndUnix, stripeTrialEndFromSignup(recent, now).trialEndUnix);
  });

  it("never charges before a free window that ends within Stripe's minimum", () => {
    const lastDay = new Date("2027-01-10T00:00:00Z");
    const anchor = checkoutTrialEnd("2026-11-20T00:00:00Z", inTenDays, lastDay);
    assert.ok(anchor.trialEndUnix !== null);
    assert.ok(anchor.trialEndUnix * 1000 >= Date.parse(inTenDays));
  });

  it("gives no trial when both have passed", () => {
    assert.equal(checkoutTrialEnd(longAgo, "2026-12-31T00:00:00Z", now).trialEndUnix, null);
    assert.equal(checkoutTrialEnd(longAgo, null, now).trialEndUnix, null);
  });
});
