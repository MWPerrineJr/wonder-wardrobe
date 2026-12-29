import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { analyticsRange } from "@/lib/analytics-range";
import { emptyAnalytics, type ShopAnalytics } from "@/lib/analytics-types";

const analyticsInput = z
  .object({
    shopId: z.string().uuid(),
    environment: z.enum(["sandbox", "live"]).optional(),
    days: z.number().int().min(7).max(365).default(30),
    /** Chosen dates, which go before a number of days. */
    from: z.iso.date().optional(),
    to: z.iso.date().optional(),
  })
  .refine(({ from, to }) => !from === !to, "Choose both dates");

export const getShopAnalytics = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => analyticsInput.parse(input))
  .handler(async ({ data, context }): Promise<ShopAnalytics> => {
    const { supabase, userId } = context;

    const { requireAnalyticsShop } = await import("@/lib/analytics-access.server");
    const { timeZone, hasPlan } = await requireAnalyticsShop(supabase, userId, data);
    if (!hasPlan) return emptyAnalytics(data.days);

    const { buildShopAnalytics } = await import("@/lib/analytics.server");
    const { from, to, days } = data;
    const range = analyticsRange(from && to ? { from, to } : { days }, timeZone, new Date());
    const result = await buildShopAnalytics(supabase, { shopId: data.shopId, range, timeZone });
    return { locked: false, ...result };
  });
