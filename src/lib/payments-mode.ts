import type { StripeEnv } from "./payments-env.ts";

/**
 * The Lovable preview. It shares the live site's database and settings, so it
 * is the one address that charges in Stripe test mode (spec R27).
 */
export const PREVIEW_HOST = "preview--cheerful-code-cottage.lovable.app";

/**
 * The Stripe mode for a request to `host`. Only an exact match on the preview
 * is test mode; anything else, look-alikes included, uses PAYMENTS_ENV, so a
 * mistake here can never make the live site charge in test mode.
 */
export function paymentsModeForHost(
  host: string | null | undefined,
  configured: StripeEnv,
): StripeEnv {
  return host === PREVIEW_HOST ? "sandbox" : configured;
}

/** A test request runs in a mode other than PAYMENTS_ENV (spec R28). */
export function isTestRequest(host: string | null | undefined, configured: StripeEnv): boolean {
  return paymentsModeForHost(host, configured) !== configured;
}

/**
 * The host a request was made to. Lovable's sandbox, where the preview runs,
 * rewrites requests to localhost and puts the public host in x-forwarded-host.
 * Anywhere else the request URL is authoritative, because that header can be
 * forged (the same rule as maps.functions.ts and calendar.functions.ts).
 */
export function publicHostOf(url: string, forwardedHost: string | null): string | undefined {
  if (!URL.canParse(url)) return undefined;
  const { hostname } = new URL(url);
  if (hostname !== "localhost") return hostname;
  const forwarded = forwardedHost?.split(",")[0]?.trim();
  return forwarded || hostname;
}

/**
 * The Stripe publishable key the browser loads for `mode`. A test request (the
 * preview of a live deployment) uses the sandbox key, and is refused without
 * one rather than loading the live key.
 */
export function clientTokenForMode(
  mode: StripeEnv,
  configured: StripeEnv,
  tokens: { configuredToken?: string; sandboxToken?: string },
): string {
  if (mode === configured) return tokens.configuredToken?.trim() ?? "";
  const sandboxToken = tokens.sandboxToken?.trim();
  if (!sandboxToken) {
    throw new Error(
      "Payments aren't set up for the preview yet: VITE_PAYMENTS_SANDBOX_CLIENT_TOKEN is missing.",
    );
  }
  if (!sandboxToken.startsWith("pk_test_")) {
    throw new Error("VITE_PAYMENTS_SANDBOX_CLIENT_TOKEN must be a pk_test_ publishable key.");
  }
  return sandboxToken;
}
