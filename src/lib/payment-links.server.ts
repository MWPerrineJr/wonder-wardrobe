import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";
import { dbError } from "@/lib/db-error";
import type { PaymentLinks } from "@/lib/payment-links";

/** The links a shop has saved. The database shows them to the shop's owner only. */
export async function loadPaymentLinks(
  supabase: SupabaseClient<Database>,
  shopId: string,
): Promise<PaymentLinks> {
  const { data, error } = await supabase
    .from("shop_payment_links")
    .select("cash_app_url, venmo_url, paypal_url, square_url")
    .eq("shop_id", shopId)
    .maybeSingle();
  if (error) throw dbError(error, "payment-links");
  return {
    cash_app: data?.cash_app_url ?? undefined,
    venmo: data?.venmo_url ?? undefined,
    paypal: data?.paypal_url ?? undefined,
    square: data?.square_url ?? undefined,
  };
}
