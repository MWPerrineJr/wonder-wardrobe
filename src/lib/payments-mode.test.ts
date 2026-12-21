import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  clientTokenForMode,
  isTestRequest,
  paymentsModeForHost,
  PREVIEW_HOST,
  publicHostOf,
} from "./payments-mode.ts";

// Spec R27: only the exact preview address is test mode; every other address,
// including look-alikes, uses PAYMENTS_ENV.
describe("paymentsModeForHost", () => {
  it("gives sandbox on the Lovable preview", () => {
    assert.equal(PREVIEW_HOST, "preview--cheerful-code-cottage.lovable.app");
    assert.equal(
      paymentsModeForHost("preview--cheerful-code-cottage.lovable.app", "live"),
      "sandbox",
    );
  });

  it("gives PAYMENTS_ENV on the live site's addresses", () => {
    for (const host of [
      "thestandingchair.com",
      "www.thestandingchair.com",
      "cheerful-code-cottage.lovable.app",
    ]) {
      assert.equal(paymentsModeForHost(host, "live"), "live", host);
    }
  });

  it("gives PAYMENTS_ENV on look-alikes of the preview", () => {
    for (const host of [
      "preview--cheerful-code-cottage.lovable.app.example.com",
      "xpreview--cheerful-code-cottage.lovable.app",
      "evil.preview--cheerful-code-cottage.lovable.app",
      "preview--cheerful-code-cottage.lovable.app:443",
      "PREVIEW--CHEERFUL-CODE-COTTAGE.LOVABLE.APP",
      "preview--cheerful-code-cottage.lovable.app.",
      " preview--cheerful-code-cottage.lovable.app",
    ]) {
      assert.equal(paymentsModeForHost(host, "live"), "live", host);
    }
  });

  it("gives PAYMENTS_ENV for an unknown or missing address", () => {
    assert.equal(paymentsModeForHost("example.com", "live"), "live");
    assert.equal(paymentsModeForHost("127.0.0.1", "sandbox"), "sandbox");
    assert.equal(paymentsModeForHost("", "live"), "live");
    assert.equal(paymentsModeForHost(undefined, "live"), "live");
    assert.equal(paymentsModeForHost(null, "live"), "live");
  });

  it("keeps sandbox on the preview of a sandbox deployment", () => {
    assert.equal(paymentsModeForHost(PREVIEW_HOST, "sandbox"), "sandbox");
  });
});

// Spec R28: a test request is one whose mode differs from PAYMENTS_ENV.
describe("isTestRequest", () => {
  it("is true only on the preview of a live deployment", () => {
    assert.equal(isTestRequest(PREVIEW_HOST, "live"), true);
    assert.equal(isTestRequest("thestandingchair.com", "live"), false);
    assert.equal(isTestRequest(PREVIEW_HOST, "sandbox"), false);
    assert.equal(isTestRequest("127.0.0.1", "sandbox"), false);
  });
});

// The address a request was made to. Lovable's sandbox (the preview) rewrites
// requests to localhost and puts the public host in x-forwarded-host; anywhere
// else the request URL is authoritative, because the header can be forged.
describe("publicHostOf", () => {
  it("uses the request URL's host outside the sandbox", () => {
    assert.equal(publicHostOf("https://thestandingchair.com/shop", null), "thestandingchair.com");
  });

  it("ignores a forged x-forwarded-host on the live site", () => {
    assert.equal(
      publicHostOf("https://thestandingchair.com/shop", PREVIEW_HOST),
      "thestandingchair.com",
    );
  });

  it("uses x-forwarded-host behind the sandbox's localhost rewrite", () => {
    assert.equal(publicHostOf("http://localhost:8080/owner", PREVIEW_HOST), PREVIEW_HOST);
    assert.equal(
      publicHostOf("http://localhost:8080/owner", `${PREVIEW_HOST}, proxy.internal`),
      PREVIEW_HOST,
    );
  });

  it("falls back to localhost when the sandbox sends no forwarded host", () => {
    assert.equal(publicHostOf("http://localhost:8080/", null), "localhost");
    assert.equal(publicHostOf("http://localhost:8080/", "  "), "localhost");
  });

  it("gives nothing for a URL it can't read", () => {
    assert.equal(publicHostOf("not a url", PREVIEW_HOST), undefined);
  });
});

// The browser loads the publishable key for its page's mode: the preview of a
// live deployment uses VITE_PAYMENTS_SANDBOX_CLIENT_TOKEN, everything else
// VITE_PAYMENTS_CLIENT_TOKEN as before.
describe("clientTokenForMode", () => {
  const tokens = { configuredToken: "pk_live_abc", sandboxToken: "pk_test_xyz" };

  it("uses the sandbox key on the preview of a live deployment", () => {
    assert.equal(clientTokenForMode("sandbox", "live", tokens), "pk_test_xyz");
  });

  it("uses the deployment's own key everywhere else", () => {
    assert.equal(clientTokenForMode("live", "live", tokens), "pk_live_abc");
    assert.equal(
      clientTokenForMode("sandbox", "sandbox", { configuredToken: "pk_test_abc" }),
      "pk_test_abc",
    );
  });

  it("refuses the preview without a sandbox key, and never loads the live key there", () => {
    assert.throws(
      () => clientTokenForMode("sandbox", "live", { configuredToken: "pk_live_abc" }),
      /VITE_PAYMENTS_SANDBOX_CLIENT_TOKEN/,
    );
    assert.throws(
      () =>
        clientTokenForMode("sandbox", "live", {
          configuredToken: "pk_live_abc",
          sandboxToken: "pk_live_wrong",
        }),
      /pk_test_/,
    );
  });
});
