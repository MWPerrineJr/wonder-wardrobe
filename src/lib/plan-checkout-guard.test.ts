import assert from "node:assert/strict";
import test from "node:test";

import { prepareForCheckout, type CheckoutGuardStripe } from "./plan-checkout-guard.ts";

const SHOP = "shop-1";
const IDS = { customerId: "cus_1", shopId: SHOP };

type Session = {
  id: string;
  mode: string;
  status: string;
  metadata: Record<string, string> | null;
};
type Subscription = { status: string; metadata: Record<string, string> };

/** Stripe with these records; `calls` lists what was asked of it, in order. */
function fakeStripe(options: {
  sessions?: Session[];
  subscriptions?: Subscription[];
  failing?: "sessions.list" | "sessions.expire" | "subscriptions.list";
  /** What a checkout turns out to be when it's looked up again. */
  statusNow?: string;
}) {
  const calls: string[] = [];
  const answer = <T>(name: string, value: T, detail = "") => {
    calls.push(detail ? `${name} ${detail}` : name);
    return options.failing === name
      ? Promise.reject(new Error(`${name} failed`))
      : Promise.resolve(value);
  };
  const stripe: CheckoutGuardStripe = {
    checkout: {
      sessions: {
        list: () => answer("sessions.list", { data: options.sessions ?? [] }),
        expire: (id) => answer("sessions.expire", {}, id),
        retrieve: (id) => answer("sessions.retrieve", { status: options.statusNow ?? "open" }, id),
      },
    },
    subscriptions: {
      list: () => answer("subscriptions.list", { data: options.subscriptions ?? [] }),
    },
  };
  return { stripe, calls };
}

const session = (id: string, shopId = SHOP, mode = "subscription", status = "open"): Session => ({
  id,
  mode,
  status,
  metadata: { shop_id: shopId },
});

test("with nothing in Stripe, checkout can start", async () => {
  const { stripe, calls } = fakeStripe({});
  assert.equal((await prepareForCheckout(stripe, IDS)).outcome, "ready");
  assert.deepEqual(calls, ["sessions.list", "subscriptions.list"]);
});

test("unfinished checkouts are closed before looking for a plan", async () => {
  const { stripe, calls } = fakeStripe({ sessions: [session("cs_1"), session("cs_2")] });
  assert.equal((await prepareForCheckout(stripe, IDS)).outcome, "ready");
  assert.deepEqual(calls, [
    "sessions.list",
    "sessions.expire cs_1",
    "sessions.expire cs_2",
    "subscriptions.list",
  ]);
});

test("another shop's checkout and a client's booking payment are left alone", async () => {
  const { stripe, calls } = fakeStripe({
    sessions: [
      session("cs_other", "shop-2"),
      session("cs_booking", SHOP, "payment"),
      { id: "cs_bare", mode: "subscription", status: "open", metadata: null },
    ],
  });
  assert.equal((await prepareForCheckout(stripe, IDS)).outcome, "ready");
  assert.deepEqual(calls, ["sessions.list", "subscriptions.list"]);
});

test("a trial, a paid plan or a retrying payment in Stripe means already paid", async () => {
  for (const status of ["trialing", "active", "past_due"]) {
    const { stripe } = fakeStripe({ subscriptions: [{ status, metadata: { shop_id: SHOP } }] });
    assert.equal((await prepareForCheckout(stripe, IDS)).outcome, "already-paid", status);
  }
});

test("an ended plan or another shop's plan doesn't block checkout", async () => {
  const { stripe } = fakeStripe({
    subscriptions: [
      { status: "canceled", metadata: { shop_id: SHOP } },
      { status: "active", metadata: { shop_id: "shop-2" } },
    ],
  });
  assert.equal((await prepareForCheckout(stripe, IDS)).outcome, "ready");
});

test("a checkout paid at the last moment counts as already paid", async () => {
  const { stripe } = fakeStripe({
    sessions: [session("cs_1")],
    subscriptions: [{ status: "trialing", metadata: { shop_id: SHOP } }],
    failing: "sessions.expire",
  });
  assert.equal((await prepareForCheckout(stripe, IDS)).outcome, "already-paid");
});

test("a checkout that another tab closed first doesn't stop this one", async () => {
  const sessions = [session("cs_1")];
  const winner = await prepareForCheckout(fakeStripe({ sessions }).stripe, IDS);
  const { stripe } = fakeStripe({ sessions, failing: "sessions.expire", statusNow: "expired" });
  assert.deepEqual(await prepareForCheckout(stripe, IDS), winner);
});

test("a checkout that was paid but has no plan yet doesn't allow another", async () => {
  const { stripe } = fakeStripe({
    sessions: [session("cs_1")],
    failing: "sessions.expire",
    statusNow: "complete",
  });
  await assert.rejects(prepareForCheckout(stripe, IDS), /sessions.expire failed/);
});

test("if Stripe can't be checked, checkout doesn't start", async () => {
  for (const failing of ["sessions.list", "sessions.expire", "subscriptions.list"] as const) {
    const { stripe } = fakeStripe({ sessions: [session("cs_1")], failing });
    await assert.rejects(prepareForCheckout(stripe, IDS), new RegExp(`${failing} failed`));
  }
});

test("a checkout that is already closed isn't closed again", async () => {
  const { stripe, calls } = fakeStripe({
    sessions: [session("cs_1", SHOP, "subscription", "expired")],
  });
  assert.equal((await prepareForCheckout(stripe, IDS)).outcome, "ready");
  assert.deepEqual(calls, ["sessions.list", "subscriptions.list"]);
});

test("two checkouts started at once share a key, and a later one gets a new key", async () => {
  const keyWith = async (sessions: Session[]) => {
    const result = await prepareForCheckout(fakeStripe({ sessions }).stripe, IDS);
    return result.outcome === "ready" ? result.idempotencyKey : null;
  };
  const other = session("cs_other", "shop-2");
  const first = await keyWith([]);
  assert.equal(await keyWith([]), first);
  assert.equal(await keyWith([other]), first, "another shop's checkout doesn't count");

  // Stripe lists the newest first.
  const second = await keyWith([session("cs_1")]);
  const third = await keyWith([session("cs_2"), session("cs_1", SHOP, "subscription", "expired")]);
  assert.equal(new Set([first, second, third]).size, 3);
});
