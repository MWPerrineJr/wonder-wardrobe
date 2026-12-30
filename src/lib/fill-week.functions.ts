import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { ContactResults } from "@/lib/client-contacts";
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

export type ContactedClient = { key: string; name: string; contactId: string; contactedOn: string };

export type Overdue = {
  /** Everyone overdue, contacted or not, as the Clients tab counts them. */
  count: number;
  /** The first few to contact. */
  first: OverdueClient[];
  /** The last few contacted lately, newest first, and how many there are in all. */
  contacted: { count: number; latest: ContactedClient[] };
  results: ContactResults;
  /** The date at the shop. */
  today: string;
};

export type FillWeek =
  | { locked: true }
  | {
      locked: false;
      days: OpenHoursDay[];
      activeProviders: number;
      overdue: Overdue;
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
