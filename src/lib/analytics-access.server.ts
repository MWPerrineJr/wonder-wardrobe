import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";
import { dbError } from "@/lib/db-error";
import type { StripeEnv } from "@/lib/payments-env";
import { requireRequestPaymentsEnv } from "@/lib/payments-request.server";

/**
 * Refuses anyone but the owner. The row rules already limit what they can read, but this keeps
 * provider and customer accounts out entirely. Analytics is part of the paid plan, so the plan is
 * checked here too: calling the function directly doesn't get past the upgrade screen.
 */
export async function requireAnalyticsShop(
  supabase: SupabaseClient<Database>,
  userId: string,
  input: { shopId: string; environment?: StripeEnv },
): Promise<{ timeZone: string; hasPlan: boolean }> {
  const { data: shop, error } = await supabase
    .from("shops")
    .select("owner_id, timezone")
    .eq("id", input.shopId)
    .maybeSingle();
  if (error) throw dbError(error, "analytics");
  if (!shop || shop.owner_id !== userId) throw new Error("Not your shop");

  const { data: hasPlan, error: planError } = await supabase.rpc("shop_has_active_analytics", {
    _shop_id: input.shopId,
    _env: requireRequestPaymentsEnv(input.environment),
  });
  if (planError) throw dbError(planError, "analytics");
  return { timeZone: shop.timezone, hasPlan: !!hasPlan };
}
