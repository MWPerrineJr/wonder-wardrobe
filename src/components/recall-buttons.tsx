import { toast } from "sonner";

import { recordClientContact } from "@/lib/client-contacts.functions";
import { recallMessage } from "@/lib/clients";

const LINK_STYLE =
  "text-label-sm border border-border-subtle rounded px-2 py-1 hover:border-primary hover:text-primary";

/** A phone may pause the page when it opens the text app; this lets the save finish anyway. */
const fetchInBackground: typeof fetch = (input, init) => fetch(input, { ...init, keepalive: true });

/** Doesn't hold up the link: the email or text app opens whether or not this works. */
function saveContact(shopId: string, clientKey: string) {
  recordClientContact({ data: { shopId, clientKey }, fetch: fetchInBackground }).catch(() =>
    toast.error("This contact may not have been saved."),
  );
}

/** Opens the owner's own email or text app with the message filled in; the app sends nothing (R11). */
export function RecallButtons({
  client,
  shopId,
  shopName,
  bookUrl,
}: {
  client: { key: string; name: string; email: string | null; phone: string | null };
  shopId: string;
  shopName: string;
  bookUrl: string;
}) {
  const msg = recallMessage(client.name, shopName, bookUrl);
  const save = () => saveContact(shopId, client.key);
  return (
    <div className="flex gap-2 justify-end">
      {client.email && (
        <a
          className={LINK_STYLE}
          onClick={save}
          href={`mailto:${client.email}?subject=${encodeURIComponent(`We miss you at ${shopName}`)}&body=${encodeURIComponent(msg)}`}
        >
          Email
        </a>
      )}
      {client.phone && (
        <a
          className={LINK_STYLE}
          onClick={save}
          href={`sms:${client.phone}?&body=${encodeURIComponent(msg)}`}
        >
          Text
        </a>
      )}
    </div>
  );
}
