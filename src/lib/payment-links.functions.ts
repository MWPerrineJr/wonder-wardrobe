import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { dbError } from "@/lib/db-error";
import { requireOwnedShop } from "@/lib/owned-shop.server";
import { normalizePaymentLink, type PaymentLinks } from "@/lib/payment-links";
import { loadPaymentLinks } from "@/lib/payment-links.server";
import { requireShopKind } from "@/lib/payments-request.server";

// Longer than a link may be, so the rule itself can say what's wrong.
const typedLink = z.string().max(2_000);

const SavePaymentLinksInput = z.object({
  shopId: z.string().uuid(),
  links: z.object({ cash_app: typedLink, venmo: typedLink, paypal: typedLink, square: typedLink }),
});

export const getPaymentLinks = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ shopId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }): Promise<PaymentLinks> => {
    await requireOwnedShop(context.supabase, context.userId, data.shopId);
    return loadPaymentLinks(context.supabase, data.shopId);
  });

export const savePaymentLinks = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => SavePaymentLinksInput.parse(input))
  .handler(async ({ data, context }): Promise<{ saved: true }> => {
    const shop = await requireOwnedShop(context.supabase, context.userId, data.shopId);
    await requireShopKind(shop.id);
    const { links } = data;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("shop_payment_links").upsert({
      shop_id: shop.id,
      cash_app_url: normalizePaymentLink("cash_app", links.cash_app),
      venmo_url: normalizePaymentLink("venmo", links.venmo),
      paypal_url: normalizePaymentLink("paypal", links.paypal),
      square_url: normalizePaymentLink("square", links.square),
      updated_at: new Date().toISOString(),
    });
    if (error) throw dbError(error, "payment-links");
    return { saved: true };
  });
