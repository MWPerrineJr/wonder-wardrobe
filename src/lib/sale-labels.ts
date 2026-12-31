import { formatMoney } from "./money.ts";
import type { PaymentMethod } from "./sale-totals.ts";

export const METHOD_NAMES: Record<PaymentMethod, string> = {
  cash: "Cash",
  own_card: "Own card reader",
  other: "Other",
};

export function signedMoney(cents: number): string {
  return cents < 0 ? `-${formatMoney(-cents)}` : formatMoney(cents);
}
