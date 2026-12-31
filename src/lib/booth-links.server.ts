import { dbError } from "@/lib/db-error";
import { shopShownHere } from "@/lib/payments-request.server";
import { isShopLive } from "@/lib/shop-live";

export type ListedRenter = {
  id: string;
  slug: string;
  name: string;
  cover_image_url: string | null;
};

/**
 * The booth renters to show on a shop's public page (R36): linked, with a live shop of the kind
 * this site shows. It returns only what each renter's own page already makes public.
 */
export async function listedRenters(hostShopId: string): Promise<ListedRenter[]> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin
    .from("booth_links")
    .select(
      "renter:shops!booth_links_renter_shop_id_fkey(id, slug, name, cover_image_url, is_test)",
    )
    .eq("host_shop_id", hostShopId)
    .not("renter_shop_id", "is", null)
    .order("accepted_at");
  if (error) throw dbError(error, "booth-links");

  const shown = data.flatMap(({ renter }) =>
    renter && shopShownHere(renter.is_test) ? [renter] : [],
  );
  const live = await Promise.all(shown.map(({ id }) => isShopLive(supabaseAdmin, id)));
  return shown
    .filter((_, i) => live[i])
    .map(({ id, slug, name, cover_image_url }) => ({ id, slug, name, cover_image_url }));
}
