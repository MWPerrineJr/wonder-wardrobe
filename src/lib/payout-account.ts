import type Stripe from "stripe";

/**
 * What the app asks Stripe for when a shop connects payouts (Accounts v2).
 * Stripe refuses the older `type: "express"` request from new platforms.
 *
 * Bookings are charged on the platform, so only the transfers capability moves
 * money. Card payments are requested too because the app takes online payments
 * for a shop only once Stripe reports `charges_enabled` for its account.
 */
export function payoutAccountRequest(
  shop: { id: string; name: string },
  owner: { id: string; email?: string },
): Stripe.V2.Core.AccountCreateParams {
  if (!owner.email) {
    throw new Error("Add an email address to your account before connecting payouts.");
  }
  return {
    display_name: shop.name,
    contact_email: owner.email,
    identity: { country: "US" },
    dashboard: "express",
    defaults: {
      responsibilities: { fees_collector: "application", losses_collector: "application" },
    },
    configuration: {
      merchant: { capabilities: { card_payments: { requested: true } } },
      recipient: {
        capabilities: { stripe_balance: { stripe_transfers: { requested: true } } },
      },
    },
    metadata: { shop_id: shop.id, userId: owner.id },
  };
}
