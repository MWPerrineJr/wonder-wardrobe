/**
 * Loaded into the test server before the app (see playwright.full.config.ts).
 * Answers the app's Stripe calls and refuses every other outside request, so a
 * test run can never charge a card, send an email or reach the hosted site.
 * Each Stripe call is appended to E2E_STRIPE_LOG for the tests to check.
 */
import { appendFileSync } from "node:fs";

const STRIPE_GATEWAY = "https://connector-gateway.lovable.dev/stripe/v1/";
const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost"]);
const realFetch = globalThis.fetch;

function stripeResponse(method, path, params) {
  const [resource, id] = path.split("/");
  if (path === "prices") {
    return { object: "list", data: [{ id: "price_test", lookup_key: params["lookup_keys[0]"] }] };
  }
  if (path === "customers/search") return { object: "search_result", data: [] };
  if (path === "customers" && method === "GET") return { object: "list", data: [] };
  if (path === "customers") return { id: "cus_test", object: "customer" };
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
    return { id: path.split("/")[2], object: "checkout.session", status: "expired" };
  }
  if (resource === "subscriptions" && method === "DELETE") return { id, status: "canceled" };
  if (resource === "subscriptions") {
    return { id, cancel_at_period_end: params["cancel_at_period_end"] === "true" };
  }
  if (path === "refunds") return { id: "re_test", object: "refund", status: "succeeded" };
  return null;
}

globalThis.fetch = async (input, init) => {
  const request = new Request(input, init);
  const url = new URL(request.url);
  if (LOCAL_HOSTS.has(url.hostname)) return realFetch(input, init);
  if (!request.url.startsWith(STRIPE_GATEWAY)) {
    throw new Error(`Blocked an outside request during tests: ${url.origin}${url.pathname}`);
  }

  const path = request.url.slice(STRIPE_GATEWAY.length).split("?")[0];
  const body = await request.text();
  const params = Object.fromEntries([...url.searchParams, ...new URLSearchParams(body)]);
  appendFileSync(
    process.env.E2E_STRIPE_LOG,
    `${JSON.stringify({
      method: request.method,
      path,
      params,
      idempotencyKey: request.headers.get("idempotency-key"),
    })}\n`,
  );

  const response = stripeResponse(request.method, path, params);
  if (response) return Response.json(response);
  return Response.json(
    { error: { message: `No fake for ${request.method} ${path}` } },
    { status: 400 },
  );
};
