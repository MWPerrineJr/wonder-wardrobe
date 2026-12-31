import { createContext, useContext } from "react";

import { getAccountantFile } from "@/lib/accountant-file.functions";
import type { AnalyticsInsightsResult } from "@/lib/analytics-insights-types";
import { getAnalyticsInsights, refreshAnalyticsInsights } from "@/lib/analytics-insights.functions";
import type { AnalyticsPeriod } from "@/lib/analytics-range";
import type { ShopAnalytics } from "@/lib/analytics-types";
import { getShopAnalytics } from "@/lib/analytics.functions";
import { completeSale, getCheckout } from "@/lib/checkout.functions";
import { recordClientContact, undoClientContact } from "@/lib/client-contacts.functions";
import { getClientReturn, type ClientReturn } from "@/lib/client-return.functions";
import {
  addClientNote,
  deleteClientNote,
  getClientDetail,
  listClients,
} from "@/lib/clients.functions";
import {
  closeDay,
  downloadSales,
  getDaySales,
  refundPhoneSale,
  refundSale,
  retryPhoneRefunds,
  voidSale,
} from "@/lib/daily-totals.functions";
import {
  addExpense,
  addRepeatingExpense,
  changeExpense,
  changeRepeatingExpense,
  deleteExpense,
  getExpenses,
  stopRepeatingExpense,
} from "@/lib/expenses.functions";
import { getFillWeek, type FillWeek } from "@/lib/fill-week.functions";
import { getMonthTotals } from "@/lib/month-totals.functions";
import {
  cancelPhonePayment,
  checkPhonePayment,
  startPhonePayment,
} from "@/lib/phone-payments.functions";
import { getStripeEnvironment } from "@/lib/stripe";

/** What the Sales, Expenses and Clients screens call, as the server has them. */
const dailyWork = {
  getDaySales,
  voidSale,
  refundSale,
  refundPhoneSale,
  retryPhoneRefunds,
  startPhonePayment,
  checkPhonePayment,
  cancelPhonePayment,
  closeDay,
  downloadSales,
  getCheckout,
  completeSale,
  getMonthTotals,
  getAccountantFile,
  getExpenses,
  addExpense,
  changeExpense,
  deleteExpense,
  addRepeatingExpense,
  changeRepeatingExpense,
  stopRepeatingExpense,
  listClients,
  getClientDetail,
  addClientNote,
  deleteClientNote,
};

/** What the screens ask with. The server checks it again, so it takes anything. */
type Questions = {
  getDaySales: { shopId: string; date?: string };
  getMonthTotals: { shopId: string; month?: string };
  getExpenses: { shopId: string; month?: string };
  getClientDetail: { shopId: string; customerId: string; walkInPhones: string[] };
};

type DailyWork = {
  [Name in keyof typeof dailyWork]: (
    request: Name extends keyof Questions
      ? { data: Questions[Name] }
      : Parameters<(typeof dailyWork)[Name]>[0],
  ) => ReturnType<(typeof dailyWork)[Name]>;
};

/** Where the owner's screens get their data. The demo gives them a sample shop's instead (R35). */
export type ShopData = DailyWork & {
  isSample: boolean;
  analytics: (shopId: string, period: AnalyticsPeriod) => Promise<ShopAnalytics>;
  fillWeek: (shopId: string) => Promise<FillWeek>;
  clientReturn: (shopId: string) => Promise<ClientReturn>;
  insights: (shopId: string, days: number) => Promise<AnalyticsInsightsResult>;
  refreshInsights: (shopId: string, days: number) => Promise<AnalyticsInsightsResult>;
  recordContact: (shopId: string, clientKey: string) => Promise<unknown>;
  undoContact: (shopId: string, contactId: string) => Promise<unknown>;
};

/** A phone may pause the page when it opens the text app; this lets the save finish anyway. */
const fetchInBackground: typeof fetch = (input, init) => fetch(input, { ...init, keepalive: true });

const serverShopData: ShopData = {
  ...dailyWork,
  isSample: false,
  analytics: (shopId, period) =>
    getShopAnalytics({ data: { shopId, ...period, environment: getStripeEnvironment() } }),
  fillWeek: (shopId) => getFillWeek({ data: { shopId, environment: getStripeEnvironment() } }),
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
