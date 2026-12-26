import { hasCurrentPlan } from "./plan-summary.ts";

type Listed<T> = Promise<{ data: T[] }>;
type ShopTag = Record<string, string> | null;

/** The Stripe calls the guard makes, so tests can stand in for them. */
export type CheckoutGuardStripe = {
  checkout: {
    sessions: {
      list(params: {
        customer: string;
        limit: number;
      }): Listed<{ id: string; mode: string; status: string | null; metadata: ShopTag }>;
      expire(id: string): Promise<unknown>;
      retrieve(id: string): Promise<{ status: string | null }>;
    };
  };
  subscriptions: {
    list(params: {
      customer: string;
      limit: number;
    }): Listed<{ status: string; metadata: ShopTag }>;
  };
};

type Ids = { customerId: string; shopId: string };

/** The most Stripe lists at once, far more than one owner can have open in a day. */
const LIST_LIMIT = 100;

type Preparation = { outcome: "ready"; idempotencyKey: string } | { outcome: "already-paid" };

/**
 * Makes sure a shop's plan can't be paid for twice, by asking Stripe rather than our own
 * records, which are empty until Stripe's message arrives. Open checkouts are closed first:
 * once they are, none can be paid while we look for a plan. Throws if Stripe can't be
 * checked, so the caller must not start a checkout then.
 *
 * The key names the checkout being replaced. Two requests at the same moment see the same
 * one, so Stripe gives both the same new checkout instead of two that can each be paid.
 */
export async function prepareForCheckout(
  stripe: CheckoutGuardStripe,
  ids: Ids,
): Promise<Preparation> {
  const checkouts = await listPlanCheckouts(stripe, ids);
  try {
    for (const checkout of checkouts) {
      if (checkout.status === "open") await closeCheckout(stripe, checkout.id);
    }
  } catch (error) {
    // Stripe refuses to close a checkout that was just paid, so the plan is there instead.
    if (await hasPlanInStripe(stripe, ids)) return { outcome: "already-paid" };
    throw error;
  }
  if (await hasPlanInStripe(stripe, ids)) return { outcome: "already-paid" };
  const replaced = checkouts[0]?.id ?? "first";
  return { outcome: "ready", idempotencyKey: `plan-checkout-${ids.shopId}-${replaced}` };
}

// One Stripe customer can own several shops, so both lookups match on the shop's tag.
// Clients' booking payments carry the same tag; only plan checkouts are subscriptions.

/** The shop's plan checkouts, open or not, newest first as Stripe lists them. */
async function listPlanCheckouts(stripe: CheckoutGuardStripe, { customerId, shopId }: Ids) {
  const all = await stripe.checkout.sessions.list({ customer: customerId, limit: LIST_LIMIT });
  return all.data.filter(
    (session) => session.mode === "subscription" && session.metadata?.["shop_id"] === shopId,
  );
}

/** Stripe refuses to close a checkout twice, which is fine when another tab got there first. */
async function closeCheckout(stripe: CheckoutGuardStripe, id: string) {
  try {
    await stripe.checkout.sessions.expire(id);
  } catch (error) {
    const { status } = await stripe.checkout.sessions.retrieve(id);
    if (status !== "expired") throw error;
  }
}

async function hasPlanInStripe(stripe: CheckoutGuardStripe, { customerId, shopId }: Ids) {
  const plans = await stripe.subscriptions.list({ customer: customerId, limit: LIST_LIMIT });
  return plans.data.some(
    (plan) => plan.metadata?.["shop_id"] === shopId && hasCurrentPlan(plan.status),
  );
}
