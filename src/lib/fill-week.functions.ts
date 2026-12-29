import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { OpenHoursDay } from "@/lib/open-hours";

export type OverdueClient = {
  key: string;
  name: string;
  email: string | null;
  phone: string | null;
  visits: number;
  spentCents: number;
  daysSinceLastVisit: number;
};

export type FillWeek =
  | { locked: true }
  | {
      locked: false;
      days: OpenHoursDay[];
      activeProviders: number;
      overdue: { count: number; first: OverdueClient[] };
    };

/** Open hours in the coming days, and who could fill them (R9). */
export const getFillWeek = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        shopId: z.string().uuid(),
        environment: z.enum(["sandbox", "live"]).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }): Promise<FillWeek> => {
    const { supabase, userId } = context;
    const { requireAnalyticsShop } = await import("@/lib/analytics-access.server");
    const { timeZone, hasPlan } = await requireAnalyticsShop(supabase, userId, data);
    if (!hasPlan) return { locked: true };
    const { loadFillWeek } = await import("@/lib/fill-week.server");
    return { locked: false, ...(await loadFillWeek(supabase, data.shopId, timeZone)) };
  });
