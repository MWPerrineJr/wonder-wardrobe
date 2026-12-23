import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { feeAcceptanceKey, useFeeAcceptance } from "@/hooks/use-fee-acceptance";
import { PROCESSING_FEE, PROCESSING_FEE_TERMS } from "@/lib/processing-fee";
import { acceptCurrentProcessingFee } from "@/lib/processing-fee.functions";

/** The fee in plain words, as on the owners page and in the email. */
function ProcessingFeeTerms() {
  return (
    <div className="flex flex-col gap-2 text-on-surface-variant text-body-md">
      <p>{PROCESSING_FEE_TERMS.cost}</p>
      <p>{PROCESSING_FEE_TERMS.refunds}</p>
      <p>{PROCESSING_FEE_TERMS.choice}</p>
    </div>
  );
}

/** Tells the owner about the fee and records that they accept it (R29). */
export function ProcessingFeeNotice({ shopId }: { shopId: string }) {
  const queryClient = useQueryClient();
  const acceptance = useFeeAcceptance(shopId);
  const [understood, setUnderstood] = useState(false);

  const accept = useMutation({
    mutationFn: () =>
      acceptCurrentProcessingFee({
        data: {
          shopId,
          rateBasisPoints: PROCESSING_FEE.basisPoints,
          fixedCents: PROCESSING_FEE.fixedCents,
        },
      }),
    onSuccess: (status) => {
      queryClient.setQueryData(feeAcceptanceKey(shopId), status);
      toast.success("Processing fee accepted.");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not save your answer"),
  });

  const acceptedAt = acceptance.data?.acceptedAt;

  return (
    <section className="bg-surface border border-border-subtle rounded-xl p-6 flex flex-col gap-4 shadow-sm">
      <h2 className="font-headline-md text-headline-md text-on-surface">
        {PROCESSING_FEE_TERMS.title}
      </h2>
      <ProcessingFeeTerms />
      {acceptance.isPending ? null : acceptance.isError ? (
        <p className="text-error text-body-md">
          We couldn't check whether you've accepted this fee. Refresh the page to try again.
        </p>
      ) : acceptedAt ? (
        <p className="font-label-md text-label-md text-on-surface">
          You accepted this fee on {new Date(acceptedAt).toLocaleDateString()}.
        </p>
      ) : (
        <>
          <p className="text-on-surface text-body-md">
            Until you accept, clients can book but can't pay online.
          </p>
          <label className="flex items-center gap-3">
            <input
              type="checkbox"
              checked={understood}
              onChange={(e) => setUnderstood(e.target.checked)}
              className="accent-[color:var(--color-primary)]"
            />
            <span className="font-label-md text-label-md text-on-surface">
              I understand and accept the processing fee.
            </span>
          </label>
          <button
            type="button"
            onClick={() => accept.mutate()}
            disabled={!understood || accept.isPending}
            className="self-start bg-primary text-on-primary rounded-lg px-5 py-2.5 font-label-md font-bold disabled:opacity-50"
          >
            {accept.isPending ? "Saving…" : "Accept the fee"}
          </button>
        </>
      )}
    </section>
  );
}
