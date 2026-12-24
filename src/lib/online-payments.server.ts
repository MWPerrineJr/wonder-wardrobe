import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";
import { dbError } from "@/lib/db-error";
import type { StripeEnv } from "@/lib/payments-env";
import { acceptanceCoversCurrentFee, type FeeAcceptance } from "@/lib/processing-fee";

type Client = SupabaseClient<Database>;

/** The rate the shop's owner accepted most recently, or null if they never did. */
export async function latestFeeAcceptance(
  client: Client,
  shopId: string,
): Promise<(FeeAcceptance & { accepted_at: string }) | null> {
  const { data, error } = await client
    .from("processing_fee_acceptances")
    .select("rate_basis_points, fixed_cents, accepted_at")
    .eq("shop_id", shopId)
    .order("accepted_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw dbError(error, "processing-fee");
  return data;
}

/**
 * The Stripe account that receives this shop's online payments, or null when the shop
 * takes none: payouts aren't connected, or the owner hasn't accepted the processing fee
 * (R29). The booking page and the booking itself both ask here, so they can't disagree.
 * Service role only.
 */
export async function onlinePaymentAccount(
  admin: Client,
  shopId: string,
  env: StripeEnv,
): Promise<string | null> {
  const [account, acceptance] = await Promise.all([
    admin
      .from("shop_payout_accounts")
      .select("stripe_account_id, charges_enabled")
      .eq("shop_id", shopId)
      .eq("environment", env)
      .maybeSingle(),
    latestFeeAcceptance(admin, shopId),
  ]);
  if (account.error) throw dbError(account.error, "payouts");
  if (!account.data?.charges_enabled || !acceptanceCoversCurrentFee(acceptance)) return null;
  return account.data.stripe_account_id;
}
