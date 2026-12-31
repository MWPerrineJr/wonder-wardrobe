import QRCode from "qrcode";
import { useEffect, useState } from "react";

import { formatMoney } from "@/lib/money";
import { clientTypesAmount, paymentLinkFor, payTo, type PaymentApp } from "@/lib/payment-links";
import { METHOD_NAMES } from "@/lib/sale-labels";

const CODE_SIZE = 220;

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
  const [image, setImage] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const url = paymentLinkFor(app, link, amountCents);
  const name = METHOD_NAMES[app];

  useEffect(() => {
    let current = true;
    // The old amount's code must not stay up while the new one is drawn.
    setImage(null);
    setFailed(false);
    QRCode.toDataURL(url, {
      width: CODE_SIZE,
      margin: 1,
      color: { dark: "#1C1917", light: "#FFFFFF" },
    }).then(
      (drawn) => current && setImage(drawn),
      () => current && setFailed(true),
    );
    return () => {
      current = false;
    };
  }, [url]);

  return (
    <div className="flex flex-col items-center gap-2 text-center border border-border-subtle rounded-xl p-4">
      <div
        className="bg-white p-3 rounded-lg border border-border-subtle"
        style={{ width: CODE_SIZE + 26, height: CODE_SIZE + 26 }}
      >
        {image && (
          <img
            src={image}
            width={CODE_SIZE}
            height={CODE_SIZE}
            alt={`${name} code for ${formatMoney(amountCents)}`}
          />
        )}
        {failed && <p className="text-black">The code couldn&apos;t be drawn. Use the link.</p>}
      </div>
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
