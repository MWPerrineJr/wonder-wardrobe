import assert from "node:assert/strict";
import test from "node:test";

import { hasCurrentPlan, inFreeWindow, planSummary } from "./plan-summary.ts";

const NONE = {
  lifetime: false,
  status: null,
  cancelAtPeriodEnd: false,
  endsOn: null,
  freeUntil: null,
  priceLabel: null,
};
const PAID = { ...NONE, endsOn: "January 25, 2027", priceLabel: "$120 / month" };

test("a trial shows when it ends and what it renews at", () => {
  assert.deepEqual(planSummary({ ...PAID, status: "trialing" }), {
    status: "Free trial",
    detail: "Trial ends January 25, 2027, then renews at $120 / month",
  });
});

test("a paid plan shows its next charge", () => {
  assert.deepEqual(planSummary({ ...PAID, status: "active" }), {
    status: "Active",
    detail: "Renews January 25, 2027 at $120 / month",
  });
});

test("with auto-renew off, a trial and a paid plan show when they end", () => {
  for (const [status, label] of [
    ["trialing", "Free trial"],
    ["active", "Active"],
  ] as const) {
    assert.deepEqual(planSummary({ ...PAID, status, cancelAtPeriodEnd: true }), {
      status: label,
      detail: "Ends on January 25, 2027, no further charges",
    });
  }
});

test("a failed payment says so", () => {
  assert.equal(planSummary({ ...PAID, status: "past_due" }).status, "Payment failed — retrying");
});

test("lifetime access has nothing to pay, even with an old subscription on file", () => {
  for (const status of [null, "active"]) {
    assert.deepEqual(planSummary({ ...PAID, status, lifetime: true }), {
      status: "Lifetime access",
      detail: "Nothing to pay and no renewal date",
    });
  }
});

test("the free window shows its last day", () => {
  assert.deepEqual(planSummary({ ...NONE, freeUntil: "January 11, 2027" }), {
    status: "Free until January 11, 2027",
    detail: "Choose a plan to keep your shop live after that",
  });
});

test("no plan, or one that has ended, asks for a plan", () => {
  for (const status of [null, "canceled", "unpaid"]) {
    assert.deepEqual(planSummary({ ...PAID, status }), {
      status: "No plan",
      detail: "Choose a plan to keep your shop live",
    });
  }
});

test("a plan that ended after auto-renew was turned off is no longer a plan", () => {
  assert.equal(
    planSummary({ ...PAID, status: "canceled", cancelAtPeriodEnd: true }).status,
    "No plan",
  );
});

test("a plan with no date yet leaves the date out", () => {
  assert.deepEqual(planSummary({ ...PAID, status: "active", endsOn: null }), {
    status: "Active",
    detail: "",
  });
});

test("only a trial, a paid plan or a retrying payment is a current plan", () => {
  for (const status of ["trialing", "active", "past_due"])
    assert.equal(hasCurrentPlan(status), true);
  for (const status of [null, "canceled", "unpaid", "paused"])
    assert.equal(hasCurrentPlan(status), false);
});

test("the free window counts only before it ends, without a plan or lifetime access", () => {
  const now = new Date("2026-12-26T12:00:00Z");
  const open = { lifetime: false, status: null, freeUntil: "2027-01-11T00:00:00Z" };
  assert.equal(inFreeWindow(open, now), true);
  assert.equal(inFreeWindow({ ...open, freeUntil: "2026-12-26T12:00:00Z" }, now), false);
  assert.equal(inFreeWindow({ ...open, freeUntil: null }, now), false);
  assert.equal(inFreeWindow({ ...open, status: "active" }, now), false);
  assert.equal(inFreeWindow({ ...open, lifetime: true }, now), false);
});
