import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  assertPaymentsConfig,
  inspectPaymentsConfig,
  parsePaymentsEnv,
  PaymentsConfigError,
  isTestRequestFor,
  newShopIsTest,
  requireModeSettings,
  requirePaymentsEnv,
  requirePaymentsEnvFor,
  storedPaymentMode,
} from "./payments-env.ts";
import { PREVIEW_HOST } from "./payments-mode.ts";

const sandbox = {
  PAYMENTS_ENV: "sandbox",
  STRIPE_SANDBOX_API_KEY: "conn_sandbox",
  PAYMENTS_SANDBOX_WEBHOOK_SECRET: "whsec_sandbox",
  LOVABLE_API_KEY: "lovable_key",
  VITE_PAYMENTS_ENV: "sandbox",
  VITE_PAYMENTS_CLIENT_TOKEN: "pk_test_abc",
};

describe("parsePaymentsEnv", () => {
  it("accepts only sandbox or live", () => {
    assert.equal(parsePaymentsEnv("sandbox"), "sandbox");
    assert.equal(parsePaymentsEnv("live"), "live");
    assert.throws(() => parsePaymentsEnv(undefined), PaymentsConfigError);
    assert.throws(() => parsePaymentsEnv("prod"), PaymentsConfigError);
  });

  it("does not treat a live secret as selecting live mode", () => {
    assert.throws(() => parsePaymentsEnv(""), PaymentsConfigError);
  });
});

describe("assertPaymentsConfig", () => {
  it("accepts a complete sandbox deployment even when a live key is also present", () => {
    const config = assertPaymentsConfig({
      ...sandbox,
      STRIPE_LIVE_API_KEY: "conn_live",
      PAYMENTS_LIVE_WEBHOOK_SECRET: "whsec_live",
    });
    assert.equal(config.env, "sandbox");
    assert.equal(config.stripeKeyName, "STRIPE_SANDBOX_API_KEY");
  });

  it("requires live credentials when PAYMENTS_ENV=live", () => {
    assert.throws(
      () =>
        assertPaymentsConfig({
          PAYMENTS_ENV: "live",
          STRIPE_SANDBOX_API_KEY: "conn_sandbox",
          PAYMENTS_SANDBOX_WEBHOOK_SECRET: "whsec_sandbox",
          LOVABLE_API_KEY: "lovable_key",
        }),
      PaymentsConfigError,
    );
    const config = assertPaymentsConfig({
      PAYMENTS_ENV: "live",
      STRIPE_LIVE_API_KEY: "conn_live",
      PAYMENTS_LIVE_WEBHOOK_SECRET: "whsec_live",
      LOVABLE_API_KEY: "lovable_key",
      VITE_PAYMENTS_ENV: "live",
      VITE_PAYMENTS_CLIENT_TOKEN: "pk_live_abc",
    });
    assert.equal(config.env, "live");
  });

  it("rejects a live publishable token on a sandbox deployment", () => {
    assert.throws(
      () =>
        assertPaymentsConfig({
          ...sandbox,
          VITE_PAYMENTS_CLIENT_TOKEN: "pk_live_abc",
        }),
      PaymentsConfigError,
    );
  });

  it("does not block the server when the VITE_* build vars are absent at runtime", () => {
    const diagnostic = inspectPaymentsConfig({
      PAYMENTS_ENV: "sandbox",
      STRIPE_SANDBOX_API_KEY: "conn_sandbox",
      PAYMENTS_SANDBOX_WEBHOOK_SECRET: "whsec_sandbox",
      LOVABLE_API_KEY: "lovable_key",
    });
    assert.equal(diagnostic.serverOk, true);
    assert.deepEqual(diagnostic.serverIssues, []);
    assert.deepEqual(diagnostic.clientIssues, []);
    assert.equal(
      assertPaymentsConfig({
        PAYMENTS_ENV: "sandbox",
        STRIPE_SANDBOX_API_KEY: "conn_sandbox",
        PAYMENTS_SANDBOX_WEBHOOK_SECRET: "whsec_sandbox",
        LOVABLE_API_KEY: "lovable_key",
      }).env,
      "sandbox",
    );
  });

  it("rejects VITE_PAYMENTS_ENV that disagrees with PAYMENTS_ENV", () => {
    assert.throws(
      () => assertPaymentsConfig({ ...sandbox, VITE_PAYMENTS_ENV: "live" }),
      PaymentsConfigError,
    );
  });
});

describe("requirePaymentsEnv", () => {
  it("rejects a client request for the other mode", () => {
    assert.equal(requirePaymentsEnv("sandbox", sandbox), "sandbox");
    assert.throws(() => requirePaymentsEnv("live", sandbox), PaymentsConfigError);
  });
});

describe("inspectPaymentsConfig", () => {
  it("reports issues without throwing", () => {
    const diagnostic = inspectPaymentsConfig({ STRIPE_LIVE_API_KEY: "conn_live" });
    assert.equal(diagnostic.ok, false);
    assert.equal(diagnostic.environment, null);
    assert.ok(diagnostic.issues[0]?.includes("PAYMENTS_ENV"));
  });
});

// Spec R27: the live deployment's preview charges in sandbox; every other
// address keeps PAYMENTS_ENV, and a preview without test settings never falls
// back to live.
const live = {
  PAYMENTS_ENV: "live",
  STRIPE_LIVE_API_KEY: "conn_live",
  PAYMENTS_LIVE_WEBHOOK_SECRET: "whsec_live",
  LOVABLE_API_KEY: "lovable_key",
};
const liveWithSandbox = {
  ...live,
  STRIPE_SANDBOX_API_KEY: "conn_sandbox",
  PAYMENTS_SANDBOX_WEBHOOK_SECRET: "whsec_sandbox",
};

describe("requirePaymentsEnvFor", () => {
  it("lets the preview of a live deployment charge in sandbox", () => {
    assert.equal(requirePaymentsEnvFor("sandbox", PREVIEW_HOST, liveWithSandbox), "sandbox");
  });

  it("refuses live mode on the preview", () => {
    assert.throws(
      () => requirePaymentsEnvFor("live", PREVIEW_HOST, liveWithSandbox),
      PaymentsConfigError,
    );
  });

  it("refuses the preview when the sandbox settings are missing, and never uses live", () => {
    assert.throws(() => requirePaymentsEnvFor("sandbox", PREVIEW_HOST, live), PaymentsConfigError);
    assert.throws(() => requirePaymentsEnvFor("live", PREVIEW_HOST, live), PaymentsConfigError);
  });

  it("keeps PAYMENTS_ENV on the live site and refuses sandbox there", () => {
    assert.equal(requirePaymentsEnvFor("live", "thestandingchair.com", liveWithSandbox), "live");
    assert.throws(
      () => requirePaymentsEnvFor("sandbox", "thestandingchair.com", liveWithSandbox),
      PaymentsConfigError,
    );
  });

  it("refuses the live site when its own settings are missing", () => {
    assert.throws(
      () =>
        requirePaymentsEnvFor("live", "thestandingchair.com", {
          PAYMENTS_ENV: "live",
          LOVABLE_API_KEY: "lovable_key",
        }),
      PaymentsConfigError,
    );
  });
});

// Shop pages and sign-up ask only whether a request is a test request, so they
// must not depend on the payment keys being set.
describe("isTestRequestFor", () => {
  it("is true only on the preview of a live deployment", () => {
    assert.equal(isTestRequestFor(PREVIEW_HOST, live), true);
    assert.equal(isTestRequestFor("thestandingchair.com", live), false);
    assert.equal(isTestRequestFor(PREVIEW_HOST, sandbox), false);
  });

  it("reads PAYMENTS_ENV alone, without the payment keys", () => {
    assert.equal(isTestRequestFor(PREVIEW_HOST, { PAYMENTS_ENV: "live" }), true);
  });

  it("is false when PAYMENTS_ENV is unset or wrong", () => {
    assert.equal(isTestRequestFor(PREVIEW_HOST, {}), false);
    assert.equal(isTestRequestFor(PREVIEW_HOST, { PAYMENTS_ENV: "production" }), false);
  });
});

// The Stripe client for one mode: the request's mode is checked by the caller,
// so this checks only that the deployment and that mode are set up.
describe("requireModeSettings", () => {
  it("allows sandbox on a live deployment that has the sandbox settings", () => {
    assert.equal(requireModeSettings("sandbox", liveWithSandbox), "sandbox");
    assert.equal(requireModeSettings("live", liveWithSandbox), "live");
  });

  it("refuses a mode whose settings are missing", () => {
    assert.throws(() => requireModeSettings("sandbox", live), /STRIPE_SANDBOX_API_KEY/);
  });

  it("refuses when the deployment itself isn't set up", () => {
    assert.throws(
      () => requireModeSettings("sandbox", { PAYMENTS_ENV: "live" }),
      PaymentsConfigError,
    );
  });
});

// Refunds and checkout closing use the mode the booking was paid in (R28).
describe("storedPaymentMode", () => {
  it("uses the payment's own mode when its settings exist", () => {
    assert.equal(storedPaymentMode("sandbox", liveWithSandbox), "sandbox");
    assert.equal(storedPaymentMode("live", liveWithSandbox), "live");
  });

  it("uses the deployment's mode for a payment with none stored", () => {
    assert.equal(storedPaymentMode(null, liveWithSandbox), "live");
  });

  it("refuses a sandbox payment when the sandbox settings are missing", () => {
    assert.throws(() => storedPaymentMode("sandbox", live), /STRIPE_SANDBOX_API_KEY/);
  });

  it("refuses a live payment on a sandbox deployment, as before", () => {
    assert.throws(
      () => storedPaymentMode("live", { ...sandbox, ...live, PAYMENTS_ENV: "sandbox" }),
      /made in live mode; this app is sandbox/,
    );
  });
});

describe("newShopIsTest", () => {
  it("marks a shop made on the preview of a live deployment as a test shop", () => {
    assert.equal(newShopIsTest(PREVIEW_HOST, { PAYMENTS_ENV: "live" }), true);
    assert.equal(newShopIsTest("thestandingchair.com", { PAYMENTS_ENV: "live" }), false);
    assert.equal(newShopIsTest(PREVIEW_HOST, { PAYMENTS_ENV: "sandbox" }), false);
  });

  // A shop's kind can't be changed later, so it never guesses "real".
  it("refuses when PAYMENTS_ENV is unset or wrong", () => {
    assert.throws(() => newShopIsTest(PREVIEW_HOST, {}), PaymentsConfigError);
    assert.throws(
      () => newShopIsTest("thestandingchair.com", { PAYMENTS_ENV: "production" }),
      PaymentsConfigError,
    );
  });
});
