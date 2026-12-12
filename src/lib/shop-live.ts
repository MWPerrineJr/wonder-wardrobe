import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";
import { dbError } from "@/lib/db-error";

/**
 * Whether a shop's public page and booking tool are on: a trial, a paid term, a
 * lifetime comp grant, or the notice window for shops that predate paid-only.
 * The rule lives in the shop_is_live() database function so the booking
 * trigger and these pages cannot disagree.
 */
export async function isShopLive(
  supabase: SupabaseClient<Database>,
  shopId: string,
): Promise<boolean> {
  const { data, error } = await supabase.rpc("shop_is_live", { _shop_id: shopId });
  if (error) throw dbError(error, "shops");
  return data === true;
}
