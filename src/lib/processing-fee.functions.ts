import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { dbError } from "@/lib/db-error";
import { latestFeeAcceptance } from "@/lib/online-payments.server";
import { requireOwnedShop } from "@/lib/owned-shop.server";
import { requireShopKind } from "@/lib/payments-request.server";
import { acceptanceCoversCurrentFee, PROCESSING_FEE } from "@/lib/processing-fee";

export type FeeAcceptanceStatus = {
  /** When the owner accepted the fee now in force; null when they still have to. */
  acceptedAt: string | null;
};

const ShopInput = z.object({ shopId: z.string().uuid() });

// The rate the owner was shown, so an old page can't accept a newer fee unseen.
const AcceptInput = ShopInput.extend({
  rateBasisPoints: z.number().int(),
  fixedCents: z.number().int(),
});

export const getFeeAcceptance = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => ShopInput.parse(input))
  .handler(async ({ data, context }): Promise<FeeAcceptanceStatus> => {
    await requireOwnedShop(context.supabase, context.userId, data.shopId);
    const latest = await latestFeeAcceptance(context.supabase, data.shopId);
    return { acceptedAt: acceptanceCoversCurrentFee(latest) ? latest!.accepted_at : null };
  });

export const acceptCurrentProcessingFee = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => AcceptInput.parse(input))
  .handler(async ({ data, context }): Promise<FeeAcceptanceStatus> => {
    const shop = await requireOwnedShop(context.supabase, context.userId, data.shopId);
    await requireShopKind(shop.id);
    if (
      data.rateBasisPoints !== PROCESSING_FEE.basisPoints ||
      data.fixedCents !== PROCESSING_FEE.fixedCents
    ) {
      throw new Error("The processing fee has changed. Refresh this page to see it.");
    }

    const latest = await latestFeeAcceptance(context.supabase, shop.id);
    if (latest && acceptanceCoversCurrentFee(latest)) return { acceptedAt: latest.accepted_at };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: saved, error } = await supabaseAdmin
      .from("processing_fee_acceptances")
      .insert({
        shop_id: shop.id,
        accepted_by: context.userId,
        rate_basis_points: PROCESSING_FEE.basisPoints,
        fixed_cents: PROCESSING_FEE.fixedCents,
      })
      .select("id, accepted_at")
      .single();
    if (error) throw dbError(error, "processing-fee");

    await emailFeeTerms(context.claims?.email as string | undefined, shop.name, saved.id);
    return { acceptedAt: saved.accepted_at };
  });

/** A copy for the owner's records. A failed email never undoes the acceptance. */
async function emailFeeTerms(email: string | undefined, shopName: string, acceptanceId: string) {
  if (!email) return;
  try {
    const { sendTemplateEmail } = await import("@/lib/email-templates/send-email");
    const { OWNER_CONTACT_EMAIL } = await import("@/lib/support");
    await sendTemplateEmail("processing-fee-accepted", email, {
      idempotencyKey: `processing-fee-accepted-${acceptanceId}`,
      replyTo: OWNER_CONTACT_EMAIL,
      templateData: { shopName },
    });
  } catch (err) {
    console.error("processing-fee-accepted email failed", err);
  }
}
