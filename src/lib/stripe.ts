import { paymentsModeForHost } from "@/lib/payments-mode";

type StripeEnv = "sandbox" | "live";

const clientToken = import.meta.env.VITE_PAYMENTS_CLIENT_TOKEN as string | undefined;
const vitePaymentsEnv = import.meta.env.VITE_PAYMENTS_ENV as string | undefined;

/** The deployment's own mode, as built into this bundle (PAYMENTS_ENV's twin). */
export function configuredEnvironment(): StripeEnv {
  if (vitePaymentsEnv === "sandbox" || vitePaymentsEnv === "live") {
    return vitePaymentsEnv;
  }
  if (clientToken?.startsWith("pk_test_")) return "sandbox";
  if (clientToken?.startsWith("pk_live_")) return "live";
  throw new Error(
    "Payments are not configured for this build. Set VITE_PAYMENTS_ENV=sandbox|live to match PAYMENTS_ENV.",
  );
}

/**
 * This page's mode, from its own address with the server's rule (spec R27).
 * The server never trusts it; it only picks which publishable key to load.
 * Callers run in the browser (signed-in pages are ssr: false). With no page
 * address the rule gives the deployment's own mode (payments-mode.test.ts).
 */
function paymentsEnvironment(): StripeEnv {
  const host = typeof window === "undefined" ? undefined : window.location.hostname;
  return paymentsModeForHost(host, configuredEnvironment());
}

export function getStripeEnvironment(): StripeEnv {
  return paymentsEnvironment();
}
