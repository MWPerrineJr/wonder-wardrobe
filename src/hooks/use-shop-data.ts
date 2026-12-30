import { createContext, useContext } from "react";

import type { AnalyticsInsightsResult } from "@/lib/analytics-insights-types";
import { getAnalyticsInsights, refreshAnalyticsInsights } from "@/lib/analytics-insights.functions";
import type { AnalyticsPeriod } from "@/lib/analytics-range";
import type { ShopAnalytics } from "@/lib/analytics-types";
import { getShopAnalytics } from "@/lib/analytics.functions";
import { recordClientContact, undoClientContact } from "@/lib/client-contacts.functions";
import { getClientReturn, type ClientReturn } from "@/lib/client-return.functions";
import { getFillWeek, type FillWeek } from "@/lib/fill-week.functions";
import { getMonthTotals, type MonthMoney } from "@/lib/month-totals.functions";
import { getStripeEnvironment } from "@/lib/stripe";

/** Where the owner's screens get their data. The demo gives them a sample shop's instead (R35). */
export type ShopData = {
  isSample: boolean;
  analytics: (shopId: string, period: AnalyticsPeriod) => Promise<ShopAnalytics>;
  fillWeek: (shopId: string) => Promise<FillWeek>;
  thisMonth: (shopId: string) => Promise<MonthMoney>;
  clientReturn: (shopId: string) => Promise<ClientReturn>;
  insights: (shopId: string, days: number) => Promise<AnalyticsInsightsResult>;
  refreshInsights: (shopId: string, days: number) => Promise<AnalyticsInsightsResult>;
  recordContact: (shopId: string, clientKey: string) => Promise<unknown>;
  undoContact: (shopId: string, contactId: string) => Promise<unknown>;
};

/** A phone may pause the page when it opens the text app; this lets the save finish anyway. */
const fetchInBackground: typeof fetch = (input, init) => fetch(input, { ...init, keepalive: true });

const serverShopData: ShopData = {
  isSample: false,
  analytics: (shopId, period) =>
    getShopAnalytics({ data: { shopId, ...period, environment: getStripeEnvironment() } }),
  fillWeek: (shopId) => getFillWeek({ data: { shopId, environment: getStripeEnvironment() } }),
  thisMonth: (shopId) => getMonthTotals({ data: { shopId } }),
  clientReturn: (shopId) =>
    getClientReturn({ data: { shopId, environment: getStripeEnvironment() } }),
  insights: (shopId, days) =>
    getAnalyticsInsights({ data: { shopId, days, environment: getStripeEnvironment() } }),
  refreshInsights: (shopId, days) =>
    refreshAnalyticsInsights({ data: { shopId, days, environment: getStripeEnvironment() } }),
  recordContact: (shopId, clientKey) =>
    recordClientContact({ data: { shopId, clientKey }, fetch: fetchInBackground }),
  undoContact: (shopId, contactId) => undoClientContact({ data: { shopId, contactId } }),
};

export const ShopDataContext = createContext<ShopData>(serverShopData);

export const useShopData = (): ShopData => useContext(ShopDataContext);
