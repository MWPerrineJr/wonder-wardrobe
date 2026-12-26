import type { StripeEnv } from "./payments-env.ts";

/**
 * The Lovable preview. It shares the live site's database and settings, so its
 * two addresses are the only ones that charge in Stripe test mode (spec R27).
 */
export const PREVIEW_HOST = "preview--cheerful-code-cottage.lovable.app";

/** The same preview by project id, which is where Lovable's own preview link goes. */
const ID_PREVIEW_HOST = "id-preview--cb8ddcf9-1e7f-46aa-9db6-91cb52002384.lovable.app";

/**
 * The Stripe mode for a request to `host`. Only an exact match on a preview
 * address is test mode; anything else, look-alikes included, uses PAYMENTS_ENV, so a
 * mistake here can never make the live site charge in test mode.
 */
export function paymentsModeForHost(
  host: string | null | undefined,
  configured: StripeEnv,
): StripeEnv {
  return host === PREVIEW_HOST || host === ID_PREVIEW_HOST ? "sandbox" : configured;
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

/**
 * The origin a request was made to, for return addresses (spec R27). The same
 * trust rule as publicHostOf; the sandbox serves the preview over https. The
 * caller still checks the result against APP_URL and APP_URL_ALLOWLIST.
 */
export function publicOriginOf(
  url: string,
  forwardedHost: string | null | undefined,
): string | undefined {
  if (!URL.canParse(url)) return undefined;
  const request = new URL(url);
  if (request.hostname !== "localhost") return request.origin;
  const forwarded = forwardedHost?.split(",")[0]?.trim();
  const candidate = `https://${forwarded}`;
  if (!forwarded || !URL.canParse(candidate)) return request.origin;
  const parsed = new URL(candidate);
  return parsed.host === forwarded ? parsed.origin : request.origin;
}

export class ShopKindError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ShopKindError";
  }
}

/**
 * Why a request can't act on a shop, or null when it can (spec R28): test
 * requests act only on test shops, and other requests only on real shops.
 */
export function shopKindError(isTestShop: boolean, testRequest: boolean): string | null {
  if (testRequest && !isTestShop) {
    return "This is a real shop. Manage its payments on thestandingchair.com.";
  }
  if (!testRequest && isTestShop) return "This test shop only opens in the preview.";
  return null;
}

export function assertShopKind(isTestShop: boolean, testRequest: boolean): void {
  const message = shopKindError(isTestShop, testRequest);
  if (message) throw new ShopKindError(message);
}

/**
 * Whether a deployment in `configured` mode may act on a payment or webhook
 * event in `mode` (R28). Only sandbox can differ: the preview of a live
 * deployment takes test payments, and a sandbox deployment never touches live
 * ones.
 */
export function acceptsPaymentsMode(mode: StripeEnv, configured: StripeEnv): boolean {
  return mode === configured || mode === "sandbox";
}
