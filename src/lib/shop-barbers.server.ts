import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";
import { dbError } from "./db-error.ts";
import { billedBarbers } from "./pricing.ts";

/** How many people on the shop's team take bookings, leaving out `exceptId` if given. */
export async function countTakingBookings(
  supabase: SupabaseClient<Database>,
  shopId: string,
  exceptId?: string,
): Promise<number> {
  let query = supabase
    .from("providers")
    .select("id", { count: "exact", head: true })
    .eq("shop_id", shopId)
    .eq("is_active", true);
  if (exceptId) query = query.neq("id", exceptId);
  const { count, error } = await query;
  if (error) throw dbError(error, "billing");
  return count ?? 0;
}

/** How many barbers the shop pays for, counted from its team. */
export async function countBilledBarbers(
  supabase: SupabaseClient<Database>,
  shopId: string,
): Promise<number> {
  return billedBarbers(await countTakingBookings(supabase, shopId));
}
