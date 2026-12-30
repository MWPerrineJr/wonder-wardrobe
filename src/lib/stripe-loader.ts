import { loadStripe, type Stripe } from "@stripe/stripe-js";

import { clientTokenForMode } from "@/lib/payments-mode";
import { configuredEnvironment, getStripeEnvironment } from "@/lib/stripe";

/*
 * Apart from stripe.ts, because importing Stripe's library already loads its script: only a page
 * that can take a payment should do that.
 */
const clientToken = import.meta.env.VITE_PAYMENTS_CLIENT_TOKEN as string | undefined;
const sandboxClientToken = import.meta.env.VITE_PAYMENTS_SANDBOX_CLIENT_TOKEN as string | undefined;

let stripePromise: Promise<Stripe | null> | null = null;

export function getStripe(): Promise<Stripe | null> {
  if (!stripePromise) {
    const token = clientTokenForMode(getStripeEnvironment(), configuredEnvironment(), {
      configuredToken: clientToken,
      sandboxToken: sandboxClientToken,
    });
    stripePromise = loadStripe(token);
  }
  return stripePromise;
}
