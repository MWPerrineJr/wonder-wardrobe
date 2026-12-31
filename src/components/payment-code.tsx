import { ScanCode } from "@/components/scan-code";
import { formatMoney } from "@/lib/money";
import { clientTypesAmount, paymentLinkFor, payTo, type PaymentApp } from "@/lib/payment-links";
import { METHOD_NAMES } from "@/lib/sale-labels";

/** The code a client scans to pay the shop in its own app. The owner says when it arrived. */
export function PaymentCode({
  app,
  link,
  amountCents,
}: {
  app: PaymentApp;
  link: string;
  amountCents: number;
}) {
  const url = paymentLinkFor(app, link, amountCents);
  const name = METHOD_NAMES[app];

  return (
    <div className="flex flex-col items-center gap-2 text-center border border-border-subtle rounded-xl p-4">
      <ScanCode url={url} label={`${name} code for ${formatMoney(amountCents)}`} />
      <p className="text-on-surface min-w-0 max-w-full break-words">
        <strong>{formatMoney(amountCents)}</strong> to{" "}
        <a href={url} target="_blank" rel="noreferrer" className="text-primary underline">
          {payTo(app, link)}
        </a>
      </p>
      <p className="text-on-surface">
        {clientTypesAmount(app)
          ? `Your client types ${formatMoney(amountCents)} after scanning.`
          : "Ask your client to check the amount after scanning."}
      </p>
      <p className="text-body-md text-on-surface-variant">
        We can&apos;t see this payment: look for it in {name} before you finish.
      </p>
    </div>
  );
}
