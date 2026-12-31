import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { useShopData } from "@/hooks/use-shop-data";
import { getPhoneMoneyOwed, type DaySales } from "@/lib/daily-totals.functions";
import { formatMoney } from "@/lib/money";

const phoneMoneyOwedKey = (shopId: string) => ["phone-money-owed", shopId];

/** An offline shop's Sales tab is locked, but its clients are still owed their money (R38). */
export function OfflinePhoneMoneyOwed({ shopId }: { shopId: string }) {
  const { data: owed, error } = useQuery({
    queryKey: phoneMoneyOwedKey(shopId),
    queryFn: () => getPhoneMoneyOwed({ data: { shopId } }),
  });
  if (error) return <p className="text-error">{error.message}</p>;
  return owed ? <PhoneMoneyOwed shopId={shopId} owed={owed} /> : null;
}

/** On every day, so a refund Stripe refused yesterday isn't missed today. */
export function PhoneMoneyOwed({ shopId, owed }: { shopId: string; owed: DaySales["phoneOwed"] }) {
  const qc = useQueryClient();
  const shopData = useShopData();
  const retry = useMutation({
    mutationFn: () => shopData.retryPhoneRefunds({ data: { shopId } }),
    onSuccess: ({ refundError }) => {
      if (refundError) toast.error(refundError);
      else toast.success("Sent back to the card.");
    },
    onError: (e: Error) => toast.error(e.message),
    onSettled: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: ["day-sales", shopId] }),
        qc.invalidateQueries({ queryKey: phoneMoneyOwedKey(shopId) }),
      ]),
  });
  if (owed.count === 0) return null;
  return (
    <section
      role="alert"
      className="bg-surface border border-error rounded-xl p-6 flex flex-col gap-4 shadow-sm"
    >
      <p className="text-on-surface">
        {owed.count === 1
          ? `A refund of ${formatMoney(owed.cents)} hasn't gone back to your client's card yet.`
          : `${owed.count} refunds, ${formatMoney(owed.cents)} in all, haven't gone back to your clients' cards yet.`}
      </p>
      <button
        type="button"
        onClick={() => retry.mutate()}
        disabled={retry.isPending}
        className="self-start bg-surface border border-border-subtle text-on-surface rounded-lg px-4 py-2 hover:border-primary transition-colors font-label-md disabled:opacity-50"
      >
        {retry.isPending ? "Trying…" : "Try again"}
      </button>
    </section>
  );
}
