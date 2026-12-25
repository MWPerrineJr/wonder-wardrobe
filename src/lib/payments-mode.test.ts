import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  acceptsPaymentsMode,
  assertShopKind,
  clientTokenForMode,
  isTestRequest,
  paymentsModeForHost,
  PREVIEW_HOST,
  publicHostOf,
  publicOriginOf,
  ShopKindError,
  shopKindError,
} from "./payments-mode.ts";

const ID_PREVIEW = "id-preview--cb8ddcf9-1e7f-46aa-9db6-91cb52002384.lovable.app";

// Spec R27: only the two exact preview addresses are test mode; every other address,
// including look-alikes, uses PAYMENTS_ENV.
describe("paymentsModeForHost", () => {
  it("gives sandbox on the Lovable preview", () => {
    assert.equal(PREVIEW_HOST, "preview--cheerful-code-cottage.lovable.app");
    assert.equal(
      paymentsModeForHost("preview--cheerful-code-cottage.lovable.app", "live"),
      "sandbox",
    );
  });

  it("gives sandbox on the address Lovable's own preview link opens", () => {
    assert.equal(paymentsModeForHost(ID_PREVIEW, "live"), "sandbox");
    assert.equal(paymentsModeForHost(ID_PREVIEW, "sandbox"), "sandbox");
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
      // Another project's preview, and changed or extended forms of ours.
      "id-preview--00000000-0000-0000-0000-000000000000.lovable.app",
      "cb8ddcf9-1e7f-46aa-9db6-91cb52002384.lovable.app",
      `${ID_PREVIEW}.example.com`,
      `x${ID_PREVIEW}`,
      `evil.${ID_PREVIEW}`,
      `${ID_PREVIEW}:443`,
      `${ID_PREVIEW}.`,
      ID_PREVIEW.toUpperCase(),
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
    assert.equal(isTestRequest(ID_PREVIEW, "live"), true);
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

describe("publicOriginOf", () => {
  it("uses the request URL's origin outside the sandbox", () => {
    assert.equal(
      publicOriginOf("https://thestandingchair.com/owner", null),
      "https://thestandingchair.com",
    );
    assert.equal(publicOriginOf("http://127.0.0.1:4173/owner", null), "http://127.0.0.1:4173");
  });

  it("ignores a forged x-forwarded-host on the live site", () => {
    assert.equal(
      publicOriginOf("https://thestandingchair.com/owner", PREVIEW_HOST),
      "https://thestandingchair.com",
    );
  });

  it("uses https and x-forwarded-host behind the sandbox's localhost rewrite", () => {
    assert.equal(
      publicOriginOf("http://localhost:8080/owner", `${PREVIEW_HOST}, proxy.internal`),
      `https://${PREVIEW_HOST}`,
    );
  });

  it("falls back to the request's own origin when the forwarded host is empty or unreadable", () => {
    assert.equal(publicOriginOf("http://localhost:8080/", null), "http://localhost:8080");
    assert.equal(publicOriginOf("http://localhost:8080/", "bad host/"), "http://localhost:8080");
  });

  it("gives nothing for a URL it can't read", () => {
    assert.equal(publicOriginOf("not a url", PREVIEW_HOST), undefined);
  });
});

// Spec R28: test requests act only on test shops, and other requests only on
// real shops.
describe("assertShopKind", () => {
  it("refuses a test request on a real shop, pointing to the live site", () => {
    assert.throws(
      () => assertShopKind(false, true),
      (error: unknown) =>
        error instanceof ShopKindError &&
        error.message === "This is a real shop. Manage its payments on thestandingchair.com.",
    );
  });

  it("refuses a live request on a test shop", () => {
    assert.throws(
      () => assertShopKind(true, false),
      (error: unknown) =>
        error instanceof ShopKindError &&
        error.message === "This test shop only opens in the preview.",
    );
  });

  it("allows a test request on a test shop and a live request on a real shop", () => {
    assert.doesNotThrow(() => assertShopKind(true, true));
    assert.doesNotThrow(() => assertShopKind(false, false));
    assert.equal(shopKindError(true, true), null);
    assert.equal(shopKindError(false, false), null);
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

// Spec R28: the webhook, refunds and cancellations work in the payment's own
// mode. Only sandbox can differ from the deployment's mode: a sandbox
// deployment never touches live payments.
describe("acceptsPaymentsMode", () => {
  it("takes the deployment's own mode", () => {
    assert.equal(acceptsPaymentsMode("live", "live"), true);
    assert.equal(acceptsPaymentsMode("sandbox", "sandbox"), true);
  });

  it("takes sandbox on a live deployment", () => {
    assert.equal(acceptsPaymentsMode("sandbox", "live"), true);
  });

  it("refuses live on a sandbox deployment", () => {
    assert.equal(acceptsPaymentsMode("live", "sandbox"), false);
  });
});
