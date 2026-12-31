import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import {
  MAX_LINK_LENGTH,
  normalizePaymentLink,
  PAYMENT_APPS,
  type PaymentApp,
  type PaymentLinks,
} from "@/lib/payment-links";
import { getPaymentLinks, savePaymentLinks } from "@/lib/payment-links.functions";

export function PaymentLinksCard({ shopId }: { shopId: string }) {
  const saved = useQuery({
    queryKey: ["payment-links", shopId],
    queryFn: () => getPaymentLinks({ data: { shopId } }),
    refetchOnWindowFocus: false,
  });

  return (
    <section
      aria-labelledby="payment-links-title"
      className="bg-surface border border-border-subtle rounded-xl p-6 flex flex-col gap-4 shadow-sm"
    >
      <div className="flex flex-col gap-1">
        <h2 id="payment-links-title" className="font-headline-md text-headline-md text-on-surface">
          Your payment links
        </h2>
        <p className="text-on-surface-variant text-body-md">
          Take payment at the chair with an app you already use. At checkout your client scans a
          code and pays you directly. We charge nothing for this and can&apos;t see the payment, so
          check your app before you finish the sale. The app may charge its own fee.
        </p>
      </div>
      {saved.isPending ? (
        <p className="text-on-surface-variant">Loading…</p>
      ) : saved.isError ? (
        <p className="text-error">{saved.error.message}</p>
      ) : (
        <LinksForm shopId={shopId} saved={saved.data} />
      )}
    </section>
  );
}

function LinksForm({ shopId, saved }: { shopId: string; saved: PaymentLinks }) {
  const qc = useQueryClient();
  const [links, setLinks] = useState<Record<PaymentApp, string>>({
    cash_app: saved.cash_app ?? "",
    venmo: saved.venmo ?? "",
    paypal: saved.paypal ?? "",
    square: saved.square ?? "",
  });
  const problems = PAYMENT_APPS.map(({ app }) => linkProblem(app, links[app]));

  const save = useMutation({
    mutationFn: () => savePaymentLinks({ data: { shopId, links } }),
    onSuccess: () => {
      toast.success("Payment links saved.");
      qc.invalidateQueries({ queryKey: ["payment-links", shopId] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {PAYMENT_APPS.map(({ app, name, placeholder }, i) => (
          <div key={app} className="flex flex-col gap-1 min-w-0">
            <label
              htmlFor={`payment-link-${app}`}
              className="font-label-md text-label-md text-on-surface-variant"
            >
              {name}
            </label>
            <input
              id={`payment-link-${app}`}
              value={links[app]}
              placeholder={placeholder}
              maxLength={MAX_LINK_LENGTH}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              aria-describedby={problems[i] ? `payment-link-${app}-problem` : undefined}
              onChange={(e) => setLinks((all) => ({ ...all, [app]: e.target.value }))}
              className="bg-surface border border-border-subtle rounded-lg px-3 py-2 text-on-surface focus:border-primary focus:outline-none"
            />
            {problems[i] && (
              <span id={`payment-link-${app}-problem`} className="text-error text-label-sm">
                {problems[i]}
              </span>
            )}
          </div>
        ))}
      </div>
      <button
        type="submit"
        disabled={save.isPending || problems.some(Boolean)}
        className="self-start bg-primary text-on-primary rounded-lg px-5 py-2.5 font-label-md font-bold disabled:opacity-50"
      >
        {save.isPending ? "Saving…" : "Save payment links"}
      </button>
    </form>
  );
}

function linkProblem(app: PaymentApp, typed: string): string | null {
  try {
    normalizePaymentLink(app, typed);
    return null;
  } catch (e) {
    return (e as Error).message;
  }
}
