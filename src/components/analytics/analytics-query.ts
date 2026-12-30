import { queryOptions } from "@tanstack/react-query";

import type { ShopData } from "@/hooks/use-shop-data";
import type { AnalyticsPeriod } from "@/lib/analytics-range";

/** Shared by the parts of the page that show these figures, so they're asked for once. */
export const analyticsQuery = (shopData: ShopData, shopId: string, period: AnalyticsPeriod) =>
  queryOptions({
    queryKey: ["owner", "analytics", shopId, period],
    queryFn: () => shopData.analytics(shopId, period),
  });
