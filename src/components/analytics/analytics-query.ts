import { queryOptions } from "@tanstack/react-query";

import { getShopAnalytics } from "@/lib/analytics.functions";
import type { AnalyticsPeriod } from "@/lib/analytics-range";
import { getStripeEnvironment } from "@/lib/stripe";

/** Shared by the parts of the page that show these figures, so they're asked for once. */
export const analyticsQuery = (shopId: string, period: AnalyticsPeriod) =>
  queryOptions({
    queryKey: ["owner", "analytics", shopId, period],
    queryFn: () =>
      getShopAnalytics({ data: { shopId, ...period, environment: getStripeEnvironment() } }),
  });
