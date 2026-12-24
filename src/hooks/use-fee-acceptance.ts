import { useQuery } from "@tanstack/react-query";

import { getFeeAcceptance } from "@/lib/processing-fee.functions";

export const feeAcceptanceKey = (shopId: string) => ["processing-fee", shopId] as const;

/** Whether the shop's owner has accepted the processing fee now in force (R29). */
export function useFeeAcceptance(shopId: string) {
  return useQuery({
    queryKey: feeAcceptanceKey(shopId),
    queryFn: () => getFeeAcceptance({ data: { shopId } }),
  });
}
