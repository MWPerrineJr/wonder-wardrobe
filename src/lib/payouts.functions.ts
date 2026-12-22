import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { dbError } from "@/lib/db-error";
import {
  currentRequestOrigin,
  requireRequestPaymentsEnv,
  requireShopKind,
} from "@/lib/payments-request.server";
import { RETURN_PATHS, resolveAppReturnUrl } from "@/lib/return-url";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// Shop-owned payout accounts (Stripe Connect Express). Client prepayments are
// charged on the platform and transferred straight to the shop's own account.

const envSchema = z.enum(["sandbox", "live"]);

export type PayoutAccount = {
  connected: boolean;
  accountId: string | null;
  chargesEnabled: boolean;
  payoutsEnabled: boolean;
  detailsSubmitted: boolean;
};

export const getPayoutAccount = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ shopId: z.string().uuid(), environment: envSchema }).parse(input),
  )
  .handler(async ({ data, context }): Promise<PayoutAccount> => {
    const environment = requireRequestPaymentsEnv(data.environment);
    const { data: row, error } = await context.supabase
      .from("shop_payout_accounts")
      .select("stripe_account_id, charges_enabled, payouts_enabled, details_submitted")
      .eq("shop_id", data.shopId)
      .eq("environment", environment)
      .maybeSingle();
    if (error) throw dbError(error, "payouts");
    return {
      connected: Boolean(row?.stripe_account_id),
      accountId: row?.stripe_account_id ?? null,
      chargesEnabled: row?.charges_enabled ?? false,
      payoutsEnabled: row?.payouts_enabled ?? false,
      detailsSubmitted: row?.details_submitted ?? false,
    };
  });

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
  if (error) throw dbError(error, "payouts");
  if (!shop || shop.owner_id !== userId) throw new Error("You don't own this shop.");
  return { id: shop.id, name: shop.name };
}

type LinkResult = { url: string } | { error: string };

/** Create (or reuse) the shop's Express account and return an onboarding link. */
export const startPayoutOnboarding = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        shopId: z.string().uuid(),
        environment: envSchema,
        returnUrl: z.string().max(2048).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }): Promise<LinkResult> => {
    const { createStripeClient, getStripeErrorMessage } = await import("@/lib/stripe.server");
    const environment = requireRequestPaymentsEnv(data.environment);
    const shop = await requireOwnedShop(context.supabase, context.userId, data.shopId);
    await requireShopKind(shop.id);

    let returnUrl: string;
    try {
      returnUrl = resolveAppReturnUrl(data.returnUrl, {
        fallbackPath: RETURN_PATHS.payouts,
        requestOrigin: currentRequestOrigin(),
      });
    } catch (error) {
      return { error: error instanceof Error ? error.message : "Return URL is not allowed" };
    }

    try {
      const stripe = createStripeClient(environment);
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

      const { data: existing } = await context.supabase
        .from("shop_payout_accounts")
        .select("stripe_account_id")
        .eq("shop_id", shop.id)
        .eq("environment", environment)
        .maybeSingle();

      let accountId = existing?.stripe_account_id ?? null;
      if (!accountId) {
        const {
          data: { user },
        } = await context.supabase.auth.getUser();
        const account = await stripe.accounts.create({
          type: "express",
          business_profile: { name: shop.name },
          ...(user?.email ? { email: user.email } : {}),
          capabilities: {
            card_payments: { requested: true },
            transfers: { requested: true },
          },
          metadata: { shop_id: shop.id, userId: context.userId },
        });
        accountId = account.id;
        const { error } = await supabaseAdmin.from("shop_payout_accounts").upsert(
          {
            shop_id: shop.id,
            environment,
            stripe_account_id: accountId,
          },
          { onConflict: "shop_id,environment" },
        );
        if (error) throw dbError(error, "payouts");
      }

      const link = await stripe.accountLinks.create({
        account: accountId,
        type: "account_onboarding",
        refresh_url: returnUrl,
        return_url: returnUrl,
      });
      return { url: link.url };
    } catch (error) {
      const message = getStripeErrorMessage(error);
      if (message.includes("signed up for Connect")) {
        return {
          error:
            "Connect isn't enabled on your Stripe account yet. Enable Connect (Express accounts) in your Stripe dashboard, then try again.",
        };
      }
      return { error: message };
    }
  });

/** Refresh capability flags from Stripe (called after onboarding returns). */
export const refreshPayoutAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ shopId: z.string().uuid(), environment: envSchema }).parse(input),
  )
  .handler(async ({ data, context }): Promise<PayoutAccount> => {
    const { createStripeClient } = await import("@/lib/stripe.server");
    const environment = requireRequestPaymentsEnv(data.environment);
    await requireOwnedShop(context.supabase, context.userId, data.shopId);
    await requireShopKind(data.shopId);

    const { data: row, error } = await context.supabase
      .from("shop_payout_accounts")
      .select("stripe_account_id")
      .eq("shop_id", data.shopId)
      .eq("environment", environment)
      .maybeSingle();
    if (error) throw dbError(error, "payouts");
    if (!row?.stripe_account_id) {
      return {
        connected: false,
        accountId: null,
        chargesEnabled: false,
        payoutsEnabled: false,
        detailsSubmitted: false,
      };
    }

    const stripe = createStripeClient(environment);
    const account = await stripe.accounts.retrieve(row.stripe_account_id);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin
      .from("shop_payout_accounts")
      .update({
        charges_enabled: account.charges_enabled ?? false,
        payouts_enabled: account.payouts_enabled ?? false,
        details_submitted: account.details_submitted ?? false,
        updated_at: new Date().toISOString(),
      })
      .eq("stripe_account_id", account.id);

    return {
      connected: true,
      accountId: account.id,
      chargesEnabled: account.charges_enabled ?? false,
      payoutsEnabled: account.payouts_enabled ?? false,
      detailsSubmitted: account.details_submitted ?? false,
    };
  });

/** Express dashboard login link so owners can see their own payouts. */
export const createPayoutLoginLink = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ shopId: z.string().uuid(), environment: envSchema }).parse(input),
  )
  .handler(async ({ data, context }): Promise<LinkResult> => {
    const { createStripeClient, getStripeErrorMessage } = await import("@/lib/stripe.server");
    const environment = requireRequestPaymentsEnv(data.environment);
    await requireOwnedShop(context.supabase, context.userId, data.shopId);
    await requireShopKind(data.shopId);

    const { data: row, error } = await context.supabase
      .from("shop_payout_accounts")
      .select("stripe_account_id")
      .eq("shop_id", data.shopId)
      .eq("environment", environment)
      .maybeSingle();
    if (error) throw dbError(error, "payouts");
    if (!row?.stripe_account_id) return { error: "Connect a payout account first." };

    try {
      const stripe = createStripeClient(environment);
      const link = await stripe.accounts.createLoginLink(row.stripe_account_id);
      return { url: link.url };
    } catch (err) {
      return { error: getStripeErrorMessage(err) };
    }
  });
