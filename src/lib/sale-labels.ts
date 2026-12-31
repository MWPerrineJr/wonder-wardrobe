import { formatMoney } from "./money.ts";
import type { SaleMethod } from "./sale-totals.ts";

export const METHOD_NAMES: Record<SaleMethod, string> = {
  phone: "Pay by phone",
  cash: "Cash",
  own_card: "Own card reader",
  cash_app: "Cash App",
  venmo: "Venmo",
  paypal: "PayPal",
  square: "Square",
  other: "Other",
};

export function signedMoney(cents: number): string {
  return cents < 0 ? `-${formatMoney(-cents)}` : formatMoney(cents);
}
