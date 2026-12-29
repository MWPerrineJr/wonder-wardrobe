import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { emptyAnalytics, type ShopAnalytics } from "@/lib/analytics-types";

const analyticsInput = z.object({
  shopId: z.string().uuid(),
  environment: z.enum(["sandbox", "live"]).optional(),
  days: z.number().int().min(7).max(365).default(30),
});

export const getShopAnalytics = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => analyticsInput.parse(input))
  .handler(async ({ data, context }): Promise<ShopAnalytics> => {
    const { supabase, userId } = context;

    const { requireAnalyticsShop } = await import("@/lib/analytics-access.server");
    const { timeZone, hasPlan } = await requireAnalyticsShop(supabase, userId, data);
    if (!hasPlan) return emptyAnalytics(data.days);

    const { buildShopAnalytics } = await import("@/lib/analytics.server");
    const result = await buildShopAnalytics(supabase, {
      shopId: data.shopId,
      days: data.days,
      timeZone,
    });
    return { locked: false, ...result };
  });
