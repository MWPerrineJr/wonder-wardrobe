import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { dbError } from "@/lib/db-error";
import { POLICIES_LAST_UPDATED } from "@/lib/legal";
import { prepareForCheckout } from "@/lib/plan-checkout-guard";
import { PLAN_PRICE_IDS, barbersLabel, cycleForPriceId, planPriceLabel } from "@/lib/pricing";
import { RETURN_PATHS, resolveAppReturnUrl } from "@/lib/return-url";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  currentRequestOrigin,
  requireRequestPaymentsEnv,
  requireShopKind,
} from "@/lib/payments-request.server";
import { countBilledBarbers } from "@/lib/shop-barbers.server";
import { TRIAL_DAYS } from "@/lib/trial";
import { isShopLive } from "@/lib/shop-live";
import { checkoutTrialEnd, signupTrialEndsAt } from "@/lib/trial-events";
import { type StripeEnv, createStripeClient, getStripeErrorMessage } from "@/lib/stripe.server";
import type Stripe from "stripe";

// Per-shop subscription, priced per barber (pricing.ts), free trial of TRIAL_DAYS. There is no
// free tier: the shop page and booking tool need a trial, paid term or comp
// grant (shop_is_live), and surveys and analytics need the same in this
// deployment's payments mode (shop_has_active_analytics).

const envSchema = z.enum(["sandbox", "live"]);

const statusInput = z.object({
  shopId: z.string().uuid(),
  environment: envSchema,
});

const checkoutInput = z.object({
  shopId: z.string().uuid(),
  environment: envSchema,
  priceId: z.enum(PLAN_PRICE_IDS),
  /** The number of barbers in the total the owner agreed to. Checked, never billed. */
  agreedBarbers: z.number().int().optional(),
  /** The "last updated" date of the policies the owner ticked the box for. */
  agreedTermsVersion: z.string().max(64).optional(),
  returnUrl: z.string().max(2048).optional(),
});

const portalInput = z.object({
  shopId: z.string().uuid(),
  environment: envSchema,
  returnUrl: z.string().max(2048).optional(),
});

const redeemInput = z.object({
  shopId: z.string().uuid(),
  code: z.string().trim().min(3).max(64),
});

const cancelInput = z.object({
  shopId: z.string().uuid(),
  environment: envSchema,
  resume: z.boolean().optional(),
});

export { TRIAL_DAYS };

export type BillingStatus = {
  hasAnalytics: boolean;
  lifetime: boolean;
  lifetimeSince: string | null;
  status: string | null;
  priceId: string | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  /** How many barbers the shop pays for. */
  barbers: number;
  /** Whether the shop page and booking tool are on (any payments mode). */
  shopLive: boolean;
  /** Free notice window for shops that predate paid-only; null for newer shops. */
  freeUntil: string | null;
  /** End of the free trial, counted from the day the shop was created. */
  signupTrialEndsAt: string | null;
  /** Whole days left in that window; 0 once it has elapsed. */
  signupTrialDaysLeft: number;
};

export const getBillingStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => statusInput.parse(input))
  .handler(async ({ data, context }): Promise<BillingStatus> => {
    const { supabase } = context;
    const environment = requireRequestPaymentsEnv(data.environment);

    const [
      { data: active, error: fnErr },
      { data: sub, error: subErr },
      barbers,
      { data: grant, error: grantErr },
      signedUpAt,
      freeUntil,
      shopLive,
    ] = await Promise.all([
      supabase.rpc("shop_has_active_analytics", {
        _shop_id: data.shopId,
        _env: environment,
      }),
      supabase
        .from("subscriptions")
        .select("status, price_id, current_period_end, cancel_at_period_end")
        .eq("shop_id", data.shopId)
        .eq("environment", environment)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      countBilledBarbers(supabase, data.shopId),
      supabase.from("comp_grants").select("redeemed_at").eq("shop_id", data.shopId).maybeSingle(),
      shopSignupDate(supabase, data.shopId),
      shopFreeUntil(supabase, data.shopId),
      isShopLive(supabase, data.shopId),
    ]);
    if (fnErr) throw dbError(fnErr, "billing");
    if (subErr) throw dbError(subErr, "billing");
    if (grantErr) throw dbError(grantErr, "billing");

    return {
      hasAnalytics: Boolean(active),
      lifetime: Boolean(grant),
      lifetimeSince: (grant as { redeemed_at?: string } | null)?.redeemed_at ?? null,
      status: sub?.status ?? null,
      priceId: sub?.price_id ?? null,
      currentPeriodEnd: sub?.current_period_end ?? null,
      cancelAtPeriodEnd: sub?.cancel_at_period_end ?? false,
      barbers,
      shopLive,
      freeUntil,
      signupTrialEndsAt: signedUpAt ? signupTrialEndsAt(signedUpAt) : null,
      signupTrialDaysLeft: (() => {
        const anchor = checkoutTrialEnd(signedUpAt, freeUntil);
        return anchor.trialEndUnix === null ? 0 : anchor.daysLeft;
      })(),
    };
  });

/** End of the free notice window for shops that predate paid-only, if any. */
async function shopFreeUntil(
  supabase: SupabaseClient<Database>,
  shopId: string,
): Promise<string | null> {
  const { data, error } = await supabase
    .from("shops")
    .select("free_until")
    .eq("id", shopId)
    .maybeSingle();
  if (error) throw dbError(error, "billing");
  return data?.free_until ?? null;
}

/**
 * The day the shop signed up — the anchor for the free trial. Falls back
 * to the shop row's creation date for shops with no signup registry entry.
 */
async function shopSignupDate(
  supabase: SupabaseClient<Database>,
  shopId: string,
): Promise<string | null> {
  const { data: signup } = await supabase
    .from("owner_signups")
    .select("signed_up_at")
    .eq("shop_id", shopId)
    .maybeSingle();
  if (signup?.signed_up_at) return signup.signed_up_at;
  const { data: shop } = await supabase
    .from("shops")
    .select("created_at")
    .eq("id", shopId)
    .maybeSingle();
  return shop?.created_at ?? null;
}

/** Redeem a complimentary lifetime-access code for a shop the caller owns. */
export const redeemCompCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => redeemInput.parse(input))
  .handler(async ({ data, context }): Promise<{ ok: true } | { error: string }> => {
    const { userId, supabase } = context;

    await requireOwnedShop(supabase, userId, data.shopId);

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: outcome, error } = await supabaseAdmin.rpc("redeem_comp_code", {
      _shop_id: data.shopId,
      _code: data.code.toUpperCase(),
      _user_id: userId,
    });
    if (error) throw dbError(error, "billing");

    if (outcome === "ok") {
      const { error: signupError } = await supabaseAdmin
        .from("owner_signups")
        .update({ plan_state: "lifetime", last_synced_at: new Date().toISOString() })
        .eq("shop_id", data.shopId);
      if (signupError) console.error("owner_signups lifetime sync failed", signupError.message);

      const { error: eventError } = await supabaseAdmin.from("owner_trial_events").insert({
        shop_id: data.shopId,
        owner_id: userId,
        event: "lifetime",
        plan_state: "lifetime",
        source: "comp_code",
      });
      if (eventError) console.error("owner_trial_events insert failed", eventError.message);
      return { ok: true };
    }
    if (outcome === "already_granted")
      return { error: "This shop already has lifetime complimentary access." };
    if (outcome === "not_owner") return { error: "You don't own this shop." };
    return { error: "That code isn't valid or has already been used." };
  });

/** Owner check through the caller's own RLS-scoped client. */
async function requireOwnedShop(
  supabase: SupabaseClient<Database>,
  userId: string,
  shopId: string,
): Promise<{ id: string; name: string }> {
  const { data: shop, error } = await supabase
    .from("shops")
    .select("id, name, owner_id")
    .eq("id", shopId)
    .maybeSingle();
  if (error) throw dbError(error, "billing");
  if (!shop || shop.owner_id !== userId) throw new Error("You don't own this shop.");
  return { id: shop.id, name: shop.name };
}

/**
 * Resolve (or create) the Stripe customer for this shop owner, tagging it with
 * userId + shop_id so later reads and webhooks can find it.
 */
async function resolveCustomer(
  stripe: ReturnType<typeof createStripeClient>,
  options: { userId: string; shopId: string; shopName: string; email?: string },
): Promise<string> {
  if (!/^[a-zA-Z0-9_-]+$/.test(options.shopId)) throw new Error("Invalid shopId");

  const found = await stripe.customers.search({
    query: `metadata['shop_id']:'${options.shopId}'`,
    limit: 1,
  });
  if (found.data.length) return found.data[0].id;

  if (options.email) {
    const existing = await stripe.customers.list({ email: options.email, limit: 1 });
    if (existing.data.length) {
      const customer = existing.data[0];
      await stripe.customers.update(customer.id, {
        metadata: { ...customer.metadata, userId: options.userId, shop_id: options.shopId },
      });
      return customer.id;
    }
  }

  const created = await stripe.customers.create({
    ...(options.email ? { email: options.email } : {}),
    name: options.shopName,
    metadata: { userId: options.userId, shop_id: options.shopId },
  });
  return created.id;
}

/** alreadyPaid: Stripe has a plan for this shop that our records don't show yet. */
type CheckoutResult = { clientSecret: string } | { alreadyPaid: true } | { error: string };

export const createCheckoutSession = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => checkoutInput.parse(input))
  .handler(async ({ data, context }): Promise<CheckoutResult> => {
    const { userId, supabase } = context;
    const environment: StripeEnv = requireRequestPaymentsEnv(data.environment);

    const shop = await requireOwnedShop(supabase, userId, data.shopId);
    await requireShopKind(shop.id);

    const { data: grant, error: grantErr } = await supabase
      .from("comp_grants")
      .select("shop_id")
      .eq("shop_id", shop.id)
      .maybeSingle();
    if (grantErr) throw dbError(grantErr, "billing");
    if (grant) {
      throw new Error(
        "This shop already has lifetime complimentary access — no subscription needed.",
      );
    }

    const { data: existing, error: exErr } = await supabase
      .from("subscriptions")
      .select("status")
      .eq("shop_id", shop.id)
      .eq("environment", environment)
      .maybeSingle();
    if (exErr) throw dbError(exErr, "billing");
    if (existing && ["trialing", "active", "past_due"].includes(existing.status)) {
      throw new Error(
        "This shop already has an analytics subscription. Use Manage billing to change or cancel it.",
      );
    }

    // A page left open while the policies changed still names the old version.
    if (data.agreedTermsVersion !== POLICIES_LAST_UPDATED) {
      return {
        error:
          "Please agree to the current Terms of Service and Cancellation Policy first. If you " +
          "already did, they've changed since: refresh the page to see the new ones.",
      };
    }

    // Someone may have joined or left the team since the owner saw the total.
    const barbers = await countBilledBarbers(supabase, shop.id);
    if (data.agreedBarbers !== barbers) {
      const total = planPriceLabel(cycleForPriceId(data.priceId) ?? "monthly", barbers);
      return {
        error:
          `Your team changed while this page was open. Your plan is now ${barbersLabel(barbers)} ` +
          `at ${total}. Refresh the page to agree to the new total.`,
      };
    }

    let returnUrl: string;
    try {
      returnUrl = resolveAppReturnUrl(data.returnUrl, {
        fallbackPath: RETURN_PATHS.billingCheckout,
        requestOrigin: currentRequestOrigin(),
      });
    } catch (error) {
      return { error: error instanceof Error ? error.message : "Return URL is not allowed" };
    }

    const trialAnchor = checkoutTrialEnd(
      await shopSignupDate(supabase, shop.id),
      await shopFreeUntil(supabase, shop.id),
    );

    try {
      const stripe = createStripeClient(environment);
      const {
        data: { user },
      } = await supabase.auth.getUser();

      const prices = await stripe.prices.list({ lookup_keys: [data.priceId] });
      if (!prices.data.length) throw new Error("Price not found");
      const price = prices.data[0];

      const customerId = await resolveCustomer(stripe, {
        userId,
        shopId: shop.id,
        shopName: shop.name,
        email: user?.email ?? undefined,
      });
      const prepared = await prepareForCheckout(stripe, { customerId, shopId: shop.id });
      if (prepared.outcome === "already-paid") return { alreadyPaid: true };

      // Kept in Stripe as the record of what the owner agreed to; Stripe adds the time.
      const metadata = { userId, shop_id: shop.id, terms_version: data.agreedTermsVersion };
      const sessionParams = {
        line_items: [{ price: price.id, quantity: barbers }],
        mode: "subscription",
        ui_mode: "embedded_page",
        return_url: returnUrl,
        customer: customerId,
        managed_payments: { enabled: true },
        metadata: { ...metadata, managed_payments: "true" },
        subscription_data: {
          ...(trialAnchor.trialEndUnix === null ? {} : { trial_end: trialAnchor.trialEndUnix }),
          metadata,
        },
      } as Stripe.Checkout.SessionCreateParams;
      const session = await stripe.checkout.sessions.create(sessionParams, {
        idempotencyKey: prepared.idempotencyKey,
      });

      return { clientSecret: session.client_secret ?? "" };
    } catch (error) {
      return { error: getStripeErrorMessage(error) };
    }
  });

type PortalResult = { url: string } | { error: string };

type CancelResult =
  { ok: true; cancelAtPeriodEnd: boolean; currentPeriodEnd: string | null } | { error: string };

/**
 * Cancel (or un-cancel) the shop's analytics subscription at the end of the
 * current paid period. Access continues until `current_period_end`. The new
 * setting is saved here so it shows at once; the webhook confirms it later.
 */
export const cancelSubscription = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => cancelInput.parse(input))
  .handler(async ({ data, context }): Promise<CancelResult> => {
    const { userId, supabase } = context;
    const environment = requireRequestPaymentsEnv(data.environment);

    await requireOwnedShop(supabase, userId, data.shopId);
    await requireShopKind(data.shopId);

    const { data: sub, error } = await supabase
      .from("subscriptions")
      .select("stripe_subscription_id, status")
      .eq("shop_id", data.shopId)
      .eq("environment", environment)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw dbError(error, "billing");
    if (!sub?.stripe_subscription_id)
      return { error: "There's no active subscription for this shop." };
    if (!["trialing", "active", "past_due"].includes(sub.status))
      return { error: "This subscription is no longer active." };

    const resume = data.resume === true;

    try {
      const stripe = createStripeClient(environment);
      const updated = await stripe.subscriptions.update(sub.stripe_subscription_id, {
        cancel_at_period_end: !resume,
      });

      const periodEnd = (updated as unknown as { current_period_end?: number }).current_period_end;
      const currentPeriodEnd = periodEnd ? new Date(periodEnd * 1000).toISOString() : null;

      // Owners can only read this table, so the server saves it with its own access.
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { error: saveError } = await supabaseAdmin
        .from("subscriptions")
        .update({
          cancel_at_period_end: !resume,
          ...(currentPeriodEnd ? { current_period_end: currentPeriodEnd } : {}),
        })
        .eq("shop_id", data.shopId)
        .eq("environment", environment)
        .eq("stripe_subscription_id", sub.stripe_subscription_id);
      // Stripe has already changed, so this isn't a failure: its message will correct the row.
      if (saveError) console.error("auto-renew save failed", saveError.message);

      return { ok: true, cancelAtPeriodEnd: !resume, currentPeriodEnd };
    } catch (err) {
      return { error: getStripeErrorMessage(err) };
    }
  });

export const createPortalSession = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => portalInput.parse(input))
  .handler(async ({ data, context }): Promise<PortalResult> => {
    const { userId, supabase } = context;
    const environment = requireRequestPaymentsEnv(data.environment);

    await requireOwnedShop(supabase, userId, data.shopId);
    await requireShopKind(data.shopId);

    const { data: sub, error } = await supabase
      .from("subscriptions")
      .select("stripe_customer_id")
      .eq("shop_id", data.shopId)
      .eq("environment", environment)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw dbError(error, "billing");
    if (!sub?.stripe_customer_id) throw new Error("No billing record for this shop yet.");

    let returnUrl: string;
    try {
      returnUrl = resolveAppReturnUrl(data.returnUrl, {
        fallbackPath: RETURN_PATHS.billingPortal,
        requestOrigin: currentRequestOrigin(),
      });
    } catch (error) {
      return { error: error instanceof Error ? error.message : "Return URL is not allowed" };
    }

    try {
      const stripe = createStripeClient(environment);
      const portal = await stripe.billingPortal.sessions.create({
        customer: sub.stripe_customer_id,
        return_url: returnUrl,
      });
      return { url: portal.url };
    } catch (err) {
      return { error: getStripeErrorMessage(err) };
    }
  });
