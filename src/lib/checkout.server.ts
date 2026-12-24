import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";
import { dbError } from "@/lib/db-error";
import { requireOwnedShop } from "@/lib/owned-shop.server";
import { requireShopKind } from "@/lib/payments-request.server";
import type { SaleSettings } from "@/lib/sale-totals";
import { isShopLive } from "@/lib/shop-live";

type Client = SupabaseClient<Database>;

/** Refuses anyone but the owner, the other kind of shop (R28), and an offline shop (R31). */
export async function requireCheckoutShop(supabase: Client, userId: string, shopId: string) {
  const shop = await requireOwnedShop(supabase, userId, shopId);
  await requireShopKind(shop.id);
  if (!(await isShopLive(supabase, shop.id))) {
    throw new Error("Your shop is offline. Choose a plan to check clients out.");
  }
  return shop;
}

export async function loadSaleSettings(supabase: Client, shopId: string): Promise<SaleSettings> {
  const { data, error } = await supabase
    .from("shops")
    .select("tax_rate_thousandths, tax_services, tax_products, cash_discount_basis_points")
    .eq("id", shopId)
    .single();
  if (error) throw dbError(error, "checkout");
  return {
    taxRateThousandths: data.tax_rate_thousandths,
    taxServices: data.tax_services,
    taxProducts: data.tax_products,
    cashDiscountBasisPoints: data.cash_discount_basis_points,
  };
}

export type CheckoutBooking = {
  id: string;
  serviceName: string;
  priceCents: number;
  providerId: string | null;
  customerName: string | null;
  startsAt: string;
  /** Paid online and still kept. */
  depositCents: number;
};

export async function loadCheckoutBooking(
  supabase: Client,
  shopId: string,
  bookingId: string,
): Promise<CheckoutBooking> {
  const { data, error } = await supabase
    .from("bookings")
    .select(
      "id, price_cents, provider_id, customer_name, starts_at, amount_paid_cents, refunded_cents, service:services(name)",
    )
    .eq("id", bookingId)
    .eq("shop_id", shopId)
    .maybeSingle();
  if (error) throw dbError(error, "checkout");
  if (!data) throw new Error("Appointment not found");
  return {
    id: data.id,
    serviceName: data.service.name,
    priceCents: data.price_cents,
    providerId: data.provider_id,
    customerName: data.customer_name,
    startsAt: data.starts_at,
    depositCents: data.amount_paid_cents - data.refunded_cents,
  };
}

export async function loadTeamAndServices(supabase: Client, shopId: string) {
  const [services, providers] = await Promise.all([
    supabase
      .from("services")
      .select("id, name, price_cents")
      .eq("shop_id", shopId)
      .eq("is_active", true)
      .order("name"),
    supabase
      .from("providers")
      .select("id, display_name, is_active")
      .eq("shop_id", shopId)
      .order("display_name"),
  ]);
  if (services.error) throw dbError(services.error, "checkout");
  if (providers.error) throw dbError(providers.error, "checkout");
  return { services: services.data, providers: providers.data };
}
