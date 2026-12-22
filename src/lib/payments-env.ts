/** Deployment payment mode. Live is never inferred from the presence of a live key. */

import { acceptsPaymentsMode, paymentsModeForHost } from "./payments-mode.ts";

export type StripeEnv = "sandbox" | "live";

export class PaymentsConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PaymentsConfigError";
  }
}

export type PaymentsConfig = {
  env: StripeEnv;
  stripeKeyName: "STRIPE_SANDBOX_API_KEY" | "STRIPE_LIVE_API_KEY";
  webhookSecretName: "PAYMENTS_SANDBOX_WEBHOOK_SECRET" | "PAYMENTS_LIVE_WEBHOOK_SECRET";
};

export type ClientTokenKind = "test" | "live" | "missing" | "other";

export type PaymentsDiagnostic = {
  environment: StripeEnv | null;
  /** True when server configuration is complete. Only this may block requests. */
  serverOk: boolean;
  /** True when both server and client-bundle configuration are complete. */
  ok: boolean;
  /** All issues (server + client bundle). */
  issues: string[];
  /** Server-side configuration issues. Blocking. */
  serverIssues: string[];
  /**
   * Client-bundle (VITE_*) issues. Never blocking at runtime: these values are
   * compile-time only and are not present in the deployed worker environment.
   */
  clientIssues: string[];
  stripeKeyConfigured: boolean;
  webhookSecretConfigured: boolean;
  lovableApiKeyConfigured: boolean;
  clientToken: ClientTokenKind;
  vitePaymentsEnv: string | null;
  webhookPath: string | null;
};

type EnvBag = Record<string, string | undefined>;

function present(value: string | undefined): boolean {
  return Boolean(value && value.trim());
}

function clientTokenKind(token: string | undefined): ClientTokenKind {
  const value = token?.trim();
  if (!value) return "missing";
  if (value.startsWith("pk_test_")) return "test";
  if (value.startsWith("pk_live_")) return "live";
  return "other";
}

export function parsePaymentsEnv(raw: string | undefined | null): StripeEnv {
  const value = (raw ?? "").trim().toLowerCase();
  if (value === "sandbox" || value === "live") return value;
  throw new PaymentsConfigError(
    "PAYMENTS_ENV must be set to sandbox or live. Live mode is not inferred from STRIPE_LIVE_API_KEY.",
  );
}

export function inspectPaymentsConfig(env: EnvBag = process.env): PaymentsDiagnostic {
  const serverIssues: string[] = [];
  const clientIssues: string[] = [];
  let environment: StripeEnv | null = null;

  try {
    environment = parsePaymentsEnv(env["PAYMENTS_ENV"]);
  } catch (error) {
    serverIssues.push(error instanceof Error ? error.message : String(error));
  }

  // VITE_* values are compile-time only: they are baked into the browser bundle
  // and are absent from the deployed server environment. Report mismatches when
  // they are visible, but never let them take the site down at runtime.
  const vitePaymentsEnv = env["VITE_PAYMENTS_ENV"]?.trim() || null;
  if (vitePaymentsEnv && vitePaymentsEnv !== "sandbox" && vitePaymentsEnv !== "live") {
    clientIssues.push("VITE_PAYMENTS_ENV must be sandbox or live when set");
  } else if (environment && vitePaymentsEnv && vitePaymentsEnv !== environment) {
    clientIssues.push(
      `VITE_PAYMENTS_ENV=${vitePaymentsEnv} does not match PAYMENTS_ENV=${environment}`,
    );
  }

  const tokenKind = clientTokenKind(env["VITE_PAYMENTS_CLIENT_TOKEN"]);
  if (environment === "sandbox" && tokenKind === "live") {
    clientIssues.push(
      "PAYMENTS_ENV=sandbox but VITE_PAYMENTS_CLIENT_TOKEN is a live publishable key",
    );
  }
  if (environment === "live" && tokenKind === "test") {
    clientIssues.push("PAYMENTS_ENV=live but VITE_PAYMENTS_CLIENT_TOKEN is a test publishable key");
  }

  const sandboxKey = present(env["STRIPE_SANDBOX_API_KEY"]);
  const liveKey = present(env["STRIPE_LIVE_API_KEY"]);
  const sandboxWhsec = present(env["PAYMENTS_SANDBOX_WEBHOOK_SECRET"]);
  const liveWhsec = present(env["PAYMENTS_LIVE_WEBHOOK_SECRET"]);
  const lovable = present(env["LOVABLE_API_KEY"]);

  if (environment === "sandbox") {
    if (!sandboxKey) serverIssues.push("PAYMENTS_ENV=sandbox requires STRIPE_SANDBOX_API_KEY");
    if (!sandboxWhsec)
      serverIssues.push("PAYMENTS_ENV=sandbox requires PAYMENTS_SANDBOX_WEBHOOK_SECRET");
  }
  if (environment === "live") {
    if (!liveKey) serverIssues.push("PAYMENTS_ENV=live requires STRIPE_LIVE_API_KEY");
    if (!liveWhsec) serverIssues.push("PAYMENTS_ENV=live requires PAYMENTS_LIVE_WEBHOOK_SECRET");
  }
  if (environment && !lovable) serverIssues.push("LOVABLE_API_KEY is not configured");

  const serverOk = serverIssues.length === 0 && environment !== null;

  return {
    environment,
    serverOk,
    ok: serverOk && clientIssues.length === 0,
    issues: [...serverIssues, ...clientIssues],
    serverIssues,
    clientIssues,
    stripeKeyConfigured: environment === "live" ? liveKey : sandboxKey,
    webhookSecretConfigured: environment === "live" ? liveWhsec : sandboxWhsec,
    lovableApiKeyConfigured: lovable,
    clientToken: tokenKind,
    vitePaymentsEnv,
    webhookPath: environment ? `/api/public/payments/webhook?env=${environment}` : null,
  };
}

export function assertPaymentsConfig(env: EnvBag = process.env): PaymentsConfig {
  const diagnostic = inspectPaymentsConfig(env);
  if (!diagnostic.serverOk || !diagnostic.environment) {
    throw new PaymentsConfigError(diagnostic.serverIssues[0] ?? "Payments are not configured");
  }
  // A visible client/server mode mismatch still blocks charging.
  if (diagnostic.clientIssues.length > 0) {
    throw new PaymentsConfigError(diagnostic.clientIssues[0]!);
  }
  return {
    env: diagnostic.environment,
    stripeKeyName:
      diagnostic.environment === "sandbox" ? "STRIPE_SANDBOX_API_KEY" : "STRIPE_LIVE_API_KEY",
    webhookSecretName:
      diagnostic.environment === "sandbox"
        ? "PAYMENTS_SANDBOX_WEBHOOK_SECRET"
        : "PAYMENTS_LIVE_WEBHOOK_SECRET",
  };
}

export function configuredPaymentsEnv(env: EnvBag = process.env): StripeEnv {
  return assertPaymentsConfig(env).env;
}

export function requirePaymentsEnv(requested: StripeEnv, env: EnvBag = process.env): StripeEnv {
  const configured = configuredPaymentsEnv(env);
  if (requested !== configured) {
    throw new PaymentsConfigError(`This deployment charges in ${configured} mode`);
  }
  return configured;
}

let loggedPaymentsConfig = false;

/** Structured log once per process. Never includes secrets. */
export function logPaymentsConfigOnce(env: EnvBag = process.env): void {
  if (loggedPaymentsConfig) return;
  loggedPaymentsConfig = true;
  const diagnostic = inspectPaymentsConfig(env);
  const payload = {
    component: "payments",
    ts: new Date().toISOString(),
    ok: diagnostic.ok,
    environment: diagnostic.environment,
    issues: diagnostic.issues,
  };
  if (diagnostic.ok) console.log(JSON.stringify(payload));
  else console.error(JSON.stringify(payload));
}

const MODE_SETTINGS: Record<StripeEnv, readonly string[]> = {
  sandbox: ["STRIPE_SANDBOX_API_KEY", "PAYMENTS_SANDBOX_WEBHOOK_SECRET", "LOVABLE_API_KEY"],
  live: ["STRIPE_LIVE_API_KEY", "PAYMENTS_LIVE_WEBHOOK_SECRET", "LOVABLE_API_KEY"],
};

/** The server settings `mode` needs that are missing. */
export function missingModeSettings(mode: StripeEnv, env: EnvBag = process.env): string[] {
  return MODE_SETTINGS[mode].filter((name) => !present(env[name]));
}

/**
 * The mode a request to `host` charges in (spec R27), checked against the mode
 * the browser asked for. The preview of a live deployment is sandbox, and if
 * the sandbox settings are missing it is refused, never charged in live mode.
 */
export function requirePaymentsEnvFor(
  requested: StripeEnv,
  host: string | null | undefined,
  env: EnvBag = process.env,
): StripeEnv {
  const configured = configuredPaymentsEnv(env);
  const mode = paymentsModeForHost(host, configured);
  if (requested !== mode) {
    throw new PaymentsConfigError(`This address charges in ${mode} mode`);
  }
  return requireModeSettings(mode, env);
}

/**
 * Stripe access in `mode`: the deployment must be set up, and so must that
 * mode. The caller has already checked the mode against the request (R27) or
 * taken it from a stored payment.
 */
export function requireModeSettings(mode: StripeEnv, env: EnvBag = process.env): StripeEnv {
  configuredPaymentsEnv(env);
  const missing = missingModeSettings(mode, env);
  if (missing.length > 0) {
    throw new PaymentsConfigError(
      `Payments aren't set up for ${mode} mode: ${missing[0]} is missing`,
    );
  }
  return mode;
}

/**
 * Whether a request to `host` is a test request (R28). It reads PAYMENTS_ENV
 * alone, so shop pages and sign-up don't depend on the payment keys; unset or
 * wrong, no request is a test request.
 */
export function isTestRequestFor(
  host: string | null | undefined,
  env: EnvBag = process.env,
): boolean {
  let configured: StripeEnv;
  try {
    configured = parsePaymentsEnv(env["PAYMENTS_ENV"]);
  } catch {
    return false;
  }
  return paymentsModeForHost(host, configured) !== configured;
}

/**
 * Whether a shop created by a request to `host` is a test shop (R28). Unlike
 * isTestRequestFor it refuses when PAYMENTS_ENV is unset or wrong: a shop's kind
 * can't be changed later, so it never guesses "real". Reads PAYMENTS_ENV alone.
 */
export function newShopIsTest(host: string | null | undefined, env: EnvBag = process.env): boolean {
  const configured = parsePaymentsEnv(env["PAYMENTS_ENV"]);
  return paymentsModeForHost(host, configured) !== configured;
}

/**
 * The mode to refund or close a stored payment in: the one it was made in
 * (R28), or the deployment's when none is stored. That mode's settings must
 * exist, and a sandbox deployment never acts on a live payment.
 */
export function storedPaymentMode(
  stored: StripeEnv | null | undefined,
  env: EnvBag = process.env,
): StripeEnv {
  const configured = configuredPaymentsEnv(env);
  const mode = stored ?? configured;
  if (!acceptsPaymentsMode(mode, configured)) {
    throw new PaymentsConfigError(
      `This payment was made in ${mode} mode; this app is ${configured}`,
    );
  }
  return requireModeSettings(mode, env);
}
