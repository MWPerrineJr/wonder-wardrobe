/**
 * Loaded into the test server before the app (see playwright.full.config.ts).
 * Answers the app's Stripe calls and refuses every other outside request, so a
 * test run can never charge a card, send an email or reach the hosted site.
 * It also writes the daily AI shop report and the analytics briefing; every other AI call is
 * refused. What the briefing was sent is appended to E2E_AI_LOG.
 * Each Stripe call is appended to E2E_STRIPE_LOG for the tests to check.
 * A test can make one shop's or owner's local request go wrong through E2E_FAULTS.
 */
import { randomUUID } from "node:crypto";
import { appendFileSync, readFileSync } from "node:fs";

const STRIPE_GATEWAY = "https://connector-gateway.lovable.dev/stripe/";
const AI_GATEWAY = "https://ai.gateway.lovable.dev/v1/chat/completions";
const AI_REPORT = {
  summary: "Customers like the cuts.",
  praise_themes: [],
  complaint_themes: [],
  suggestions: [],
};
const AI_BRIEFING = {
  headline: "Haircuts lead your sales.",
  drivers: [{ metric: "Sales", movement: "Up", cause: "Haircuts", tone: "positive" }],
  actions: [{ title: "Keep going", detail: "It works.", impact: "low", evidence: "Sales" }],
  risks: [],
};
const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost"]);
const realFetch = globalThis.fetch;

/** Plan checkouts by repeat-protection key, for every shop: the app must pick out its own. */
const planCheckouts = new Map();

/** Barbers on each running plan, by subscription. A plan starts with one. */
const planBarbers = new Map();

/** Pay by phone pages by id, and refunds by payment. */
const phonePages = new Map();
const refundsByPayment = new Map();

function openPhonePage(params) {
  const id = `cs_test_phone_${randomUUID()}`;
  const amounts = Object.keys(params).filter((key) => key.endsWith("[unit_amount]"));
  const page = {
    id,
    object: "checkout.session",
    mode: "payment",
    status: "open",
    payment_status: "unpaid",
    currency: "usd",
    amount_total: amounts.reduce((total, key) => total + Number(params[key]), 0),
    payment_intent: null,
    expires_at: Number(params.expires_at),
    metadata: { phone_payment_id: params["metadata[phone_payment_id]"] },
    // Stands in for the hosted payment page. The test says when the client has paid.
    url: params["success_url"],
  };
  phonePages.set(id, page);
  return page;
}

/** As it is now: a test pays an open page with the "phone-paid" fault. */
function phonePage(id) {
  const page = phonePages.get(id);
  if (page?.status === "open" && hasFault("phone-paid", page.metadata.phone_payment_id)) {
    Object.assign(page, {
      status: "complete",
      payment_status: "paid",
      payment_intent: `pi_${id}`,
    });
  }
  return page;
}

/** As in Stripe, a paid page can't be closed. */
function closePhonePage(id) {
  const page = phonePage(id);
  if (page.status !== "open") return null;
  page.status = "expired";
  return page;
}

function refund(params, idempotencyKey) {
  const payment = params.payment_intent;
  if (hasFault("refund-fails", payment) && !hasFault("refund-works-again", payment)) return null;
  const refunds = refundsByPayment.get(payment) ?? [];
  const earlier = refunds.find((made) => made.idempotencyKey === idempotencyKey);
  if (earlier) return earlier;
  const made = {
    id: `re_${randomUUID()}`,
    object: "refund",
    status:
      hasFault("refund-ends-failed", payment) && refunds.length === 0 ? "failed" : "succeeded",
    metadata: { refund_key: params["metadata[refund_key]"] },
    idempotencyKey,
  };
  refundsByPayment.set(payment, [...refunds, made]);
  return made;
}

/** Checkouts and plans on one customer. All shops share a customer here. */
function planRecords(path, params) {
  if (params.customer.startsWith("cus_unreachable_")) return null;
  if (path === "checkout/sessions")
    return { object: "list", data: [...planCheckouts.values()].reverse() };
  const paid = faultIds("plan-paid-in-stripe");
  return {
    object: "list",
    data: paid.map((shop_id) => ({
      id: `sub_${shop_id}`,
      status: "trialing",
      metadata: { shop_id },
    })),
  };
}

/** As Stripe does, the same key gives back the same checkout. */
function openPlanCheckout(params, idempotencyKey) {
  if (planCheckouts.has(idempotencyKey)) return planCheckouts.get(idempotencyKey);
  const session = {
    id: `cs_test_plan_${randomUUID()}`,
    object: "checkout.session",
    mode: "subscription",
    status: "open",
    metadata: { shop_id: params["metadata[shop_id]"] },
    client_secret: "cs_test_secret",
  };
  planCheckouts.set(idempotencyKey, session);
  return session;
}

function stripeResponse(method, path, params, idempotencyKey) {
  const [resource, id] = path.split("/");
  if (method === "GET" && (path === "checkout/sessions" || path === "subscriptions")) {
    return planRecords(path, params);
  }
  if (path === "prices") {
    return { object: "list", data: [{ id: "price_test", lookup_key: params["lookup_keys[0]"] }] };
  }
  if (path === "customers/search") {
    const shopId = faultIds("plan-lookup-fails").find((id) => params.query.includes(id));
    const data = shopId ? [{ id: `cus_unreachable_${shopId}`, object: "customer" }] : [];
    return { object: "search_result", data };
  }
  if (path === "customers" && method === "GET") return { object: "list", data: [] };
  if (path === "customers") return { id: "cus_test", object: "customer" };
  if (path === "checkout/sessions" && params.mode === "subscription")
    return openPlanCheckout(params, idempotencyKey);
  if (path === "checkout/sessions" && params["metadata[phone_payment_id]"])
    return openPhonePage(params);
  if (path.startsWith("checkout/sessions/cs_test_phone_")) {
    if (
      hasFault(
        "phone-page-unreachable",
        phonePages.get(path.split("/")[2])?.metadata.phone_payment_id,
      )
    )
      return null;
    return path.endsWith("/expire")
      ? closePhonePage(path.split("/")[2])
      : phonePage(path.split("/")[2]);
  }
  if (path === "checkout/sessions") {
    const bookingId = params["metadata[booking_id]"];
    return {
      id: `cs_test_${bookingId ?? params["metadata[shop_id]"]}`,
      object: "checkout.session",
      client_secret: "cs_test_secret",
      // Stands in for the hosted payment page: paying brings the customer straight back.
      url: bookingId ? params["success_url"] : null,
    };
  }
  if (path.startsWith("checkout/sessions/") && path.endsWith("/expire")) {
    const plan = [...planCheckouts.values()].find((s) => s.id === path.split("/")[2]);
    if (plan) plan.status = "expired";
    return { id: path.split("/")[2], object: "checkout.session", status: "expired" };
  }
  if (resource === "subscriptions" && method === "DELETE") return { id, status: "canceled" };
  if (resource === "subscriptions" && method === "GET") {
    if (hasFault("plan-unreachable", id) && !hasFault("plan-reachable-again", id)) return null;
    const items = [{ id: `si_${id}`, quantity: planBarbers.get(id) ?? 1 }];
    const status = hasFault("plan-on-trial", id) ? "trialing" : "active";
    return { id, object: "subscription", status, items: { data: items } };
  }
  if (resource === "subscriptions" && params["items[0][quantity]"]) {
    planBarbers.set(id, Number(params["items[0][quantity]"]));
    return { id, object: "subscription", status: "active" };
  }
  if (resource === "subscriptions") {
    return { id, cancel_at_period_end: params["cancel_at_period_end"] === "true" };
  }
  // Stripe's own setup pages: finishing them brings the owner straight back, ready.
  if (path === "account_links") return { object: "account_link", url: params["return_url"] };
  if (path === "v2/core/accounts" && method === "POST") {
    return { id: `acct_${params.metadata.shop_id}`, object: "v2.core.account" };
  }
  // Creating one here (POST accounts) has no fake: Stripe refuses it for new platforms.
  if (resource === "accounts" && method === "GET") {
    return {
      id,
      object: "account",
      charges_enabled: true,
      payouts_enabled: true,
      details_submitted: true,
    };
  }
  if (path === "refunds" && method === "GET")
    return { object: "list", data: refundsByPayment.get(params.payment_intent) ?? [] };
  if (path === "refunds") return refund(params, idempotencyKey);
  return null;
}

/** An answer as the AI gateway streams it: one chunk of text, then the end. */
function aiResponse(answer) {
  const chunk = (delta, finish_reason) =>
    `data: ${JSON.stringify({ id: "ai_test", choices: [{ index: 0, delta, finish_reason }] })}\n\n`;
  const body =
    chunk({ role: "assistant", content: JSON.stringify(answer) }, null) +
    chunk({}, "stop") +
    "data: [DONE]\n\n";
  return new Response(body, { headers: { "content-type": "text/event-stream" } });
}

/** Whose requests should go wrong in this way. */
const faultIds = (name) =>
  readFileSync(process.env.E2E_FAULTS, "utf8")
    .split("\n")
    .filter((line) => line.startsWith(`${name} `))
    .map((line) => line.slice(name.length + 1));

const hasFault = (name, id) => faultIds(name).includes(id);

/** The local database and login server, except where a test asked for a fault. */
async function localResponse(input, init, method, url) {
  if (method === "GET" && url.pathname === "/rest/v1/shop_payout_accounts") {
    const shopId = url.searchParams.get("shop_id")?.replace("eq.", "");
    if (hasFault("payout-lookup-fails", shopId)) {
      return Response.json({ message: "Test fault: lookup failed" }, { status: 500 });
    }
  }
  if (method === "GET" && url.pathname === "/rest/v1/client_contacts") {
    const shopId = url.searchParams.get("shop_id")?.replace("eq.", "");
    if (hasFault("contacts-lookup-fails", shopId)) {
      return Response.json({ message: "Test fault: lookup failed" }, { status: 500 });
    }
  }
  if (method === "GET" && url.pathname === "/rest/v1/comp_grants") {
    const shopId = url.searchParams.get("shop_id")?.replace("eq.", "");
    if (hasFault("plan-status-fails", shopId)) {
      return Response.json({ message: "Test fault: lookup failed" }, { status: 500 });
    }
  }
  const response = await realFetch(input, init);
  if (method === "GET" && url.pathname === "/auth/v1/user" && response.ok) {
    const user = await response.clone().json();
    if (hasFault("owner-has-no-email", user.id)) return Response.json({ ...user, email: "" });
  }
  return response;
}

globalThis.fetch = async (input, init) => {
  const request = new Request(input, init);
  const url = new URL(request.url);
  if (LOCAL_HOSTS.has(url.hostname)) return localResponse(input, init, request.method, url);
  if (request.url === AI_GATEWAY) {
    const sent = await request.clone().text();
    if (sent.includes("operations report")) return aiResponse(AI_REPORT);
    if (sent.includes("operations analyst")) {
      appendFileSync(process.env.E2E_AI_LOG, `${JSON.stringify(sent)}\n`);
      return aiResponse(AI_BRIEFING);
    }
  }
  if (!request.url.startsWith(STRIPE_GATEWAY)) {
    throw new Error(`Blocked an outside request during tests: ${url.origin}${url.pathname}`);
  }

  // v1 paths are logged without their version; v2 paths keep it, and send JSON.
  const path = request.url.slice(STRIPE_GATEWAY.length).split("?")[0].replace(/^v1\//, "");
  const body = await request.text();
  const isJson = request.headers.get("content-type")?.includes("application/json");
  const params =
    isJson && body
      ? JSON.parse(body)
      : Object.fromEntries([...url.searchParams, ...new URLSearchParams(body)]);
  appendFileSync(
    process.env.E2E_STRIPE_LOG,
    `${JSON.stringify({
      method: request.method,
      path,
      params,
      idempotencyKey: request.headers.get("idempotency-key"),
    })}\n`,
  );

  const idempotencyKey = request.headers.get("idempotency-key");
  const response = stripeResponse(request.method, path, params, idempotencyKey);
  if (response) return Response.json(response);
  return Response.json(
    { error: { message: `No fake for ${request.method} ${path}` } },
    { status: 400 },
  );
};
