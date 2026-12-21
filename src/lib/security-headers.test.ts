import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { applySecurityHeaders, securityHeaders } from "./security-headers.ts";

describe("securityHeaders", () => {
  it("sets CSP, referrer policy, and nosniff", () => {
    const headers = securityHeaders(new Request("https://thestandingchair.com/"));
    assert.equal(headers["referrer-policy"], "strict-origin-when-cross-origin");
    assert.equal(headers["x-content-type-options"], "nosniff");
    assert.match(headers["content-security-policy"] ?? "", /default-src 'self'/);
    assert.ok(headers["strict-transport-security"]);
  });

  it("lets the browser reach the configured backend, whatever its domain", () => {
    const headers = securityHeaders(
      new Request("https://thestandingchair.com/"),
      "https://project-prod.lovable.cloud",
    );
    const connectSrc = (headers["content-security-policy"] ?? "")
      .split("; ")
      .find((directive) => directive.startsWith("connect-src"));
    assert.ok(connectSrc?.split(" ").includes("https://project-prod.lovable.cloud"));
    assert.ok(connectSrc?.split(" ").includes("wss://project-prod.lovable.cloud"));
  });

  // Stripe's CSP guide (docs.stripe.com/security/guide): embedded Checkout draws its form
  // from checkout.stripe.com, and Stripe.js loads from *.js.stripe.com. Without them the
  // subscribe page shows an empty box where the payment form should be.
  it("lets Stripe's embedded checkout load", () => {
    const policy = securityHeaders(new Request("https://thestandingchair.com/"))[
      "content-security-policy"
    ];
    const sources = (name: string) =>
      (policy ?? "")
        .split("; ")
        .find((directive) => directive.startsWith(`${name} `))
        ?.split(" ") ?? [];
    for (const directive of ["frame-src", "script-src", "connect-src"]) {
      assert.ok(
        sources(directive).includes("https://checkout.stripe.com"),
        `${directive} allows https://checkout.stripe.com`,
      );
    }
    for (const directive of ["frame-src", "script-src"]) {
      assert.ok(
        sources(directive).includes("https://*.js.stripe.com"),
        `${directive} allows https://*.js.stripe.com`,
      );
    }
  });

  it("omits HSTS on http", () => {
    const headers = securityHeaders(new Request("http://127.0.0.1:8080/"));
    assert.equal(headers["strict-transport-security"], undefined);
  });
});

describe("applySecurityHeaders", () => {
  it("does not overwrite an existing CSP", () => {
    const existing = new Response("ok", {
      headers: { "content-security-policy": "default-src 'none'" },
    });
    const next = applySecurityHeaders(existing, new Request("https://example.com/"));
    assert.equal(next.headers.get("content-security-policy"), "default-src 'none'");
  });
});
