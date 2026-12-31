import type { ShopData } from "@/hooks/use-shop-data";
import { sampleAnswers } from "@/lib/demo-answers";

/** Shown by the screens as the reason a save didn't happen. */
async function savesNothing(): Promise<never> {
  throw new Error("This is a demo, so nothing was saved.");
}

/** Every answer is calculated here in the browser. Nothing goes to the server (R35). */
export function sampleShopData(now: Date): ShopData & { startAt: { date: string; month: string } } {
  const answers = sampleAnswers(now);
  return {
    isSample: true,
    startAt: answers.startAt,
    analytics: async (_shopId, period) => answers.analytics(period),
    fillWeek: async () => answers.fillWeek(),
    clientReturn: async () => answers.clientReturn(),
    insights: async (_shopId, days) => answers.insights(days),
    refreshInsights: async (_shopId, days) => answers.insights(days),
    recordContact: async (_shopId, clientKey) => answers.recordContact(clientKey),
    undoContact: async (_shopId, contactId) => answers.undoContact(contactId),

    getDaySales: async ({ data }) => answers.daySales(data.date),
    getMonthTotals: async ({ data }) => answers.monthTotals(data.month),
    getExpenses: async ({ data }) => answers.monthExpenses(data.month),
    listClients: async () => answers.clients(),
    getClientDetail: async ({ data }) => answers.clientDetail(data.customerId, data.walkInPhones),
    getCheckout: async () => answers.checkout(),
    downloadSales: async () => answers.salesFile(),
    getAccountantFile: async () => answers.accountantFile(),

    completeSale: savesNothing,
    voidSale: savesNothing,
    refundSale: savesNothing,
    closeDay: savesNothing,
    addExpense: savesNothing,
    changeExpense: savesNothing,
    deleteExpense: savesNothing,
    addRepeatingExpense: savesNothing,
    changeRepeatingExpense: savesNothing,
    stopRepeatingExpense: savesNothing,
    addClientNote: savesNothing,
    deleteClientNote: savesNothing,
  };
}
