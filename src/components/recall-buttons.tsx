import { recallMessage } from "@/lib/clients";

const LINK_STYLE =
  "text-label-sm border border-border-subtle rounded px-2 py-1 hover:border-primary hover:text-primary";

/** Opens the owner's own email or text app with the message filled in; the app sends nothing (R11). */
export function RecallButtons({
  client,
  shopName,
  bookUrl,
}: {
  client: { name: string; email: string | null; phone: string | null };
  shopName: string;
  bookUrl: string;
}) {
  const msg = recallMessage(client.name, shopName, bookUrl);
  return (
    <div className="flex gap-2 justify-end">
      {client.email && (
        <a
          className={LINK_STYLE}
          href={`mailto:${client.email}?subject=${encodeURIComponent(`We miss you at ${shopName}`)}&body=${encodeURIComponent(msg)}`}
        >
          Email
        </a>
      )}
      {client.phone && (
        <a className={LINK_STYLE} href={`sms:${client.phone}?&body=${encodeURIComponent(msg)}`}>
          Text
        </a>
      )}
    </div>
  );
}
