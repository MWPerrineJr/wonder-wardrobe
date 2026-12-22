// The payments mode of the request being served (spec R27) and the kind of
// shop it may act on (R28). A thin wrapper: the rules live in payments-mode.ts
// and payments-env.ts, which the unit tests can load; getRequest() only works
// inside TanStack Start.
import { getRequest } from "@tanstack/react-start/server";

import { dbError } from "./db-error.ts";
import {
  configuredPaymentsEnv,
  isTestRequestFor,
  newShopIsTest,
  requirePaymentsEnvFor,
  type StripeEnv,
} from "./payments-env.ts";
import {
  assertShopKind,
  paymentsModeForHost,
  publicHostOf,
  publicOriginOf,
  shopKindError,
} from "./payments-mode.ts";

/** The public host of the request being served, or undefined outside one. */
export function currentRequestHost(): string | undefined {
  const request = getRequest();
  if (!request) return undefined;
  return publicHostOf(request.url, request.headers.get("x-forwarded-host"));
}

/** The public origin of the request being served, for return addresses. */
export function currentRequestOrigin(): string | undefined {
  const request = getRequest();
  if (!request) return undefined;
  return publicOriginOf(request.url, request.headers.get("x-forwarded-host"));
}

/** The mode this request charges in. */
export function currentPaymentsMode(): StripeEnv {
  return paymentsModeForHost(currentRequestHost(), configuredPaymentsEnv());
}

/**
 * Whether this request is a test request (the preview of a live deployment).
 * Reads PAYMENTS_ENV alone, so shop pages and sign-up don't need the keys.
 */
export function isCurrentTestRequest(): boolean {
  return isTestRequestFor(currentRequestHost());
}

/** Whether a shop this request creates is a test shop; refuses when PAYMENTS_ENV is wrong. */
export function isCurrentNewShopTest(): boolean {
  return newShopIsTest(currentRequestHost());
}

/**
 * The browser's requested mode, checked against this request's own mode. Left
 * out (feedback, analytics and insights), it is that mode.
 */
export function requireRequestPaymentsEnv(requested?: StripeEnv): StripeEnv {
  const host = currentRequestHost();
  return requirePaymentsEnvFor(
    requested ?? paymentsModeForHost(host, configuredPaymentsEnv()),
    host,
  );
}

/** Whether a shop is a test shop. Unknown shops count as real. */
export async function shopIsTest(shopId: string): Promise<boolean> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin
    .from("shops")
    .select("is_test")
    .eq("id", shopId)
    .maybeSingle();
  if (error) throw dbError(error, "shops");
  return data?.is_test ?? false;
}

/**
 * Refuse an action on the other kind of shop (R28). Call it after the
 * ownership check, so it tells nothing about shops the caller can't see.
 */
export async function requireShopKind(shopId: string): Promise<void> {
  assertShopKind(await shopIsTest(shopId), isCurrentTestRequest());
}

/** Whether this request shows the shop's page and booking (R28). */
export function shopShownHere(isTestShop: boolean): boolean {
  return shopKindError(isTestShop, isCurrentTestRequest()) === null;
}
