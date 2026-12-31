// Keeps the number of barbers on a shop's Stripe plan the same as its team (spec R12).
// Relative imports only: the payments webhook loads this, and its unit tests run in plain Node.
import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";
import type { BillingCycle } from "./legal.ts";
import { storedPaymentMode, type StripeEnv } from "./payments-env.ts";
import { CURRENT_STATUSES, hasCurrentPlan } from "./plan-summary.ts";
import { cycleForPriceId } from "./pricing.ts";
import { countBilledBarbers } from "./shop-barbers.server.ts";
import { createStripeClient } from "./stripe.server.ts";

type Db = SupabaseClient<Database>;

export type RunningPlan = { subscriptionId: string; mode: StripeEnv; cycle: BillingCycle };

/** The plan a shop pays for by the barber: none with lifetime access or once it has ended. */
export async function runningPlan(db: Db, shopId: string): Promise<RunningPlan | null> {
  const [grant, plans] = await Promise.all([
    db.from("comp_grants").select("shop_id").eq("shop_id", shopId).maybeSingle(),
    db
      .from("subscriptions")
      .select("stripe_subscription_id, environment, price_id")
      .eq("shop_id", shopId)
      .in("status", CURRENT_STATUSES)
      .order("created_at", { ascending: false })
      .limit(1),
  ]);
  if (grant.error) throw new Error(`lifetime access lookup: ${grant.error.message}`);
  if (plans.error) throw new Error(`plan lookup: ${plans.error.message}`);
  const plan = plans.data[0];
  const cycle = cycleForPriceId(plan?.price_id ?? null);
  if (grant.data || !plan?.stripe_subscription_id || !cycle) return null;
  return {
    subscriptionId: plan.stripe_subscription_id,
    mode: plan.environment as StripeEnv,
    cycle,
  };
}

/** The team can change while Stripe is being updated, so the count is checked again after. */
const MAX_ROUNDS = 3;

/**
 * Sets the plan in Stripe to the shop's team. Returns whether it changed anything. The unused
 * days of someone who leaves are credited, so stopping and starting again can't charge twice.
 */
export async function matchPlanToTeam(admin: Db, shopId: string): Promise<boolean> {
  const plan = await runningPlan(admin, shopId);
  if (!plan) return false;
  const stripe = createStripeClient(storedPaymentMode(plan.mode));

  let changed = false;
  for (let round = 0; round < MAX_ROUNDS; round += 1) {
    const [barbers, subscription] = await Promise.all([
      countBilledBarbers(admin, shopId),
      stripe.subscriptions.retrieve(plan.subscriptionId),
    ]);
    const item = subscription.items.data[0];
    if (!item || !hasCurrentPlan(subscription.status) || item.quantity === barbers) break;
    // A yearly plan's next bill can be a year away, so added barbers are charged at once, but
    // never during the free trial.
    const onTrial = subscription.status === "trialing";
    const chargeNow = plan.cycle === "yearly" && !onTrial && barbers > (item.quantity ?? 0);
    await stripe.subscriptions.update(plan.subscriptionId, {
      items: [{ id: item.id, quantity: barbers }],
      proration_behavior: chargeNow ? "always_invoice" : "create_prorations",
    });
    changed = true;
  }
  return changed;
}

/** The same, for after a change that is already saved: the daily check catches a failure. */
export async function matchPlanAfterChange(admin: Db, shopId: string): Promise<void> {
  try {
    await matchPlanToTeam(admin, shopId);
  } catch (error) {
    console.error("plan not matched to team", { shop_id: shopId, error: String(error) });
  }
}

const PAGE_SIZE = 500;
const AT_ONCE = 5;

/** The daily check: every running plan against its team. */
export async function matchAllPlans(admin: Db) {
  const counts = { checked: 0, corrected: 0, failed: 0 };
  const check = async (shopId: string) => {
    counts.checked += 1;
    try {
      if (await matchPlanToTeam(admin, shopId)) counts.corrected += 1;
    } catch (error) {
      counts.failed += 1;
      console.error("plan check failed", { shop_id: shopId, error: String(error) });
    }
  };

  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await admin
      .from("subscriptions")
      .select("shop_id")
      .in("status", CURRENT_STATUSES)
      .order("id")
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(`plans to check: ${error.message}`);
    for (let i = 0; i < data.length; i += AT_ONCE) {
      await Promise.all(data.slice(i, i + AT_ONCE).map((row) => check(row.shop_id)));
    }
    if (data.length < PAGE_SIZE) return counts;
  }
}
