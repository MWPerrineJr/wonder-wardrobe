import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { ReturnMonth } from "@/lib/analytics-types";

export type ClientReturn = { locked: true } | { locked: false; months: ReturnMonth[] };

/** Loads apart from the charts, because it reads every visit and doesn't follow their dates. */
export const getClientReturn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        shopId: z.string().uuid(),
        environment: z.enum(["sandbox", "live"]).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }): Promise<ClientReturn> => {
    const { supabase, userId } = context;
    const { requireAnalyticsShop } = await import("@/lib/analytics-access.server");
    const { timeZone, hasPlan } = await requireAnalyticsShop(supabase, userId, data);
    if (!hasPlan) return { locked: true };

    const { allPages } = await import("@/lib/all-pages");
    const { returnByMonth } = await import("@/lib/analytics-return");
    const visits = await allPages("analytics", (from, to) =>
      supabase
        .from("bookings")
        .select("customer_id, customer_name, customer_phone, source, starts_at, status")
        .eq("shop_id", data.shopId)
        .order("id")
        .range(from, to),
    );
    return { locked: false, months: returnByMonth(visits, timeZone, new Date()) };
  });
