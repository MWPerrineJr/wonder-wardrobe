import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { toast } from "sonner";

import { ScanCode } from "@/components/scan-code";
import { useShopData } from "@/hooks/use-shop-data";
import { formatMoney } from "@/lib/money";
import type { PhonePaymentState, StartedPhonePayment } from "@/lib/phone-payments.functions";

/** Quick enough for someone standing at the chair. */
const CHECK_EVERY_MS = 3_000;

/** The code, and then how the payment ended. It stands in for the ticket, which can't change now. */
export function PhonePaymentWait({
  shopId,
  payment,
  onCancelled,
  onDone,
}: {
  shopId: string;
  payment: StartedPhonePayment;
  onCancelled: () => void;
  onDone: () => void;
}) {
  const qc = useQueryClient();
  const shopData = useShopData();
  const data = { shopId, paymentId: payment.id };
  const queryKey = ["phone-payment", payment.id];
  const check = useQuery({
    queryKey,
    queryFn: () => shopData.checkPhonePayment({ data }),
    refetchInterval: ({ state }) =>
      state.data && state.data.status !== "waiting" ? false : CHECK_EVERY_MS,
    // The owner may be looking at another app while the client pays.
    refetchIntervalInBackground: true,
    retry: false,
  });
  const cancel = useMutation({
    mutationFn: () => shopData.cancelPhonePayment({ data }),
    onSuccess: (state) => {
      if (state.status === "cancelled") onCancelled();
      else qc.setQueryData(queryKey, state);
    },
    onError: () => toast.error("The payment page couldn't be closed. Try again in a moment."),
  });
  const status = check.data?.status ?? "waiting";

  useEffect(() => {
    if (status === "waiting") return;
    qc.invalidateQueries({ queryKey: ["provider-range"] });
    qc.invalidateQueries({ queryKey: ["day-sales", shopId] });
  }, [status, shopId, qc]);

  if (status === "cancelled") {
    return (
      <div role="status" className="flex flex-col gap-3 pb-6">
        <p className="text-on-surface">The code has expired. Nothing was charged.</p>
        <button
          type="button"
          onClick={onCancelled}
          className="border border-border-subtle rounded-lg px-5 py-3 font-label-md text-on-surface hover:border-primary"
        >
          Back to the ticket
        </button>
      </div>
    );
  }
  if (check.data && status !== "waiting") return <Ended state={check.data} onDone={onDone} />;
  return (
    <div className="flex flex-col items-center gap-3 text-center pb-6">
      <ScanCode url={payment.url} label={`Code to pay ${formatMoney(payment.amountCents)}`} />
      <p className="text-on-surface">
        <strong>{formatMoney(payment.amountCents)}</strong> plus the tip they choose
      </p>
      <p role="status" className="text-on-surface">
        Waiting for payment…
      </p>
      <p className="text-body-md text-on-surface-variant">
        Your client scans this with their camera. The sale saves by itself when they pay.
      </p>
      {check.isError && (
        <p className="text-error text-label-md">We can&apos;t check right now. Still trying.</p>
      )}
      <a href={payment.url} target="_blank" rel="noreferrer" className="text-primary underline">
        Open the payment page
      </a>
      <button
        type="button"
        onClick={() => cancel.mutate()}
        disabled={cancel.isPending}
        className="border border-border-subtle rounded-lg px-5 py-3 font-label-md text-on-surface hover:border-primary disabled:opacity-50"
      >
        {cancel.isPending ? "Cancelling…" : "Cancel payment"}
      </button>
    </div>
  );
}

function Ended({ state, onDone }: { state: PhonePaymentState; onDone: () => void }) {
  const paid = formatMoney(state.amountCents + state.tipCents);
  return (
    <div role="status" className="flex flex-col gap-3 pb-6">
      {state.status === "paid" ? (
        <p className="font-headline-md text-headline-md text-on-surface">
          Paid: {paid}
          {state.tipCents > 0 && `, with a ${formatMoney(state.tipCents)} tip`}
        </p>
      ) : (
        <>
          <p className="font-headline-md text-headline-md text-on-surface">No sale was saved</p>
          <p className="text-on-surface">
            {state.refundReason}{" "}
            {state.status === "refunded"
              ? `Your client's ${paid} is on its way back to their card.`
              : `Your client is owed ${paid}. The Sales tab shows when it has been sent back.`}
          </p>
        </>
      )}
      <button
        type="button"
        onClick={onDone}
        className="bg-primary text-on-primary rounded-lg px-5 py-3 font-label-md font-bold"
      >
        Done
      </button>
    </div>
  );
}
