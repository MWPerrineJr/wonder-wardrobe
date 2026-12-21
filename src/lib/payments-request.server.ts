// The payments mode of the request being served (spec R27). A thin wrapper:
// the rules live in payments-mode.ts and payments-env.ts, which the unit tests
// can load; getRequest() only works inside TanStack Start.
import { getRequest } from "@tanstack/react-start/server";

import { configuredPaymentsEnv, requirePaymentsEnvFor, type StripeEnv } from "./payments-env.ts";
import { isTestRequest, paymentsModeForHost, publicHostOf } from "./payments-mode.ts";

/** The public host of the request being served, or undefined outside one. */
export function currentRequestHost(): string | undefined {
  const request = getRequest();
  if (!request) return undefined;
  return publicHostOf(request.url, request.headers.get("x-forwarded-host"));
}

/** The mode this request charges in. */
export function currentPaymentsMode(): StripeEnv {
  return paymentsModeForHost(currentRequestHost(), configuredPaymentsEnv());
}

/** Whether this request is a test request (the preview of a live deployment). */
export function isCurrentTestRequest(): boolean {
  return isTestRequest(currentRequestHost(), configuredPaymentsEnv());
}

/** The browser's requested mode, checked against this request's own mode. */
export function requireRequestPaymentsEnv(requested: StripeEnv): StripeEnv {
  return requirePaymentsEnvFor(requested, currentRequestHost());
}
