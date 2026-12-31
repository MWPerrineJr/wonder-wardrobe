import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { listBoothLinks, removeBoothLink, type BoothLinks } from "@/lib/booth-links.functions";

const smallButtonCls =
  "text-label-sm border border-border-subtle px-3 py-1.5 rounded hover:border-primary transition disabled:opacity-60";
const rowCls = "py-4 flex flex-wrap items-center justify-between gap-3";

type Linked = { linkId: string; name: string };

/** People who rent a chair here and run their own shop, and where this shop rents one (R36). */
export function BoothRentersPanel({ shopId }: { shopId: string }) {
  const queryClient = useQueryClient();
  const queryKey = ["owner", "booth-links", shopId] as const;
  const { data: links, error } = useQuery({
    queryKey,
    queryFn: () => listBoothLinks({ data: { shopId } }),
  });
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey });
    queryClient.invalidateQueries({ queryKey: ["public"] });
  };
  const onError = (e: Error) => toast.error(e.message);
  const remove = useMutation({
    mutationFn: (linkId: string) => removeBoothLink({ data: { shopId, linkId } }),
    onSuccess: refresh,
    onError,
  });
  const [ending, setEnding] = useState<Linked | null>(null);

  return (
    <section className="bg-surface border border-border-subtle rounded-xl p-6 shadow-sm max-w-2xl">
      <h2 className="font-headline-md text-[20px] font-semibold text-on-surface">Booth renters</h2>
      <p className="text-on-surface-variant text-body-md mt-1 mb-4">
        People who rent a chair here and run their own shop in the app. Their clients and money stay
        in their own account.
      </p>
      {links?.renters.length === 0 && links.invites.length === 0 && (
        <p className="text-body-md text-on-surface">
          None yet. Choose "Rents a booth" above to invite someone.
        </p>
      )}
      {error && <p className="text-error text-body-md">{error.message}</p>}
      {links && (
        <ul className="flex flex-col divide-y divide-border-subtle">
          {links.renters.map((renter) => (
            <LinkedShop
              key={renter.linkId}
              shop={renter}
              note={renter.isLive ? "On your page" : "Not on your page: their shop is offline"}
              onEnd={setEnding}
            />
          ))}
          {links.invites.map((open) => (
            <InviteRow
              key={open.linkId}
              invite={open}
              isBusy={remove.isPending}
              onCancel={() => remove.mutate(open.linkId)}
            />
          ))}
        </ul>
      )}
      {links && links.hosts.length > 0 && (
        <>
          <h3 className="font-label-md text-label-md font-semibold text-on-surface mt-8">
            You rent at
          </h3>
          <ul className="flex flex-col divide-y divide-border-subtle">
            {links.hosts.map((host) => (
              <LinkedShop key={host.linkId} shop={host} onEnd={setEnding} />
            ))}
          </ul>
        </>
      )}
      <EndLinkDialog
        shop={ending}
        onClose={() => setEnding(null)}
        onConfirm={(linkId) => remove.mutate(linkId)}
      />
    </section>
  );
}

function LinkedShop({
  shop,
  note,
  onEnd,
}: {
  shop: Linked;
  note?: string;
  onEnd: (shop: Linked) => void;
}) {
  return (
    <li className={rowCls}>
      <div className="min-w-0">
        <p className="font-label-md text-label-md text-on-surface break-words">{shop.name}</p>
        {note && <p className="text-label-sm text-on-surface-variant">{note}</p>}
      </div>
      <button
        type="button"
        aria-label={`End link with ${shop.name}`}
        onClick={() => onEnd(shop)}
        className={smallButtonCls}
      >
        End link
      </button>
    </li>
  );
}

function InviteRow({
  invite,
  isBusy,
  onCancel,
}: {
  invite: BoothLinks["invites"][number];
  isBusy: boolean;
  onCancel: () => void;
}) {
  const address = `${window.location.origin}/booth-invite/${invite.token}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(address);
      toast.success("Link copied.");
    } catch {
      // Some browsers refuse; the address is there to select.
      toast.error("Couldn't copy the link. Select it and copy it yourself.");
    }
  };
  if (invite.daysLeft === 0) {
    return (
      <li className={rowCls}>
        <p className="text-body-md text-on-surface-variant">This invite expired.</p>
        <button type="button" disabled={isBusy} onClick={onCancel} className={smallButtonCls}>
          Remove
        </button>
      </li>
    );
  }
  return (
    <li className={rowCls}>
      <label className="flex flex-col gap-1 flex-1 min-w-[220px]">
        <span className="text-label-sm text-on-surface-variant">
          Invite, expires in {invite.daysLeft} {invite.daysLeft === 1 ? "day" : "days"}
        </span>
        <input
          readOnly
          aria-label="Invite link"
          value={address}
          onFocus={(e) => e.target.select()}
          className="w-full bg-surface-container border border-border-subtle rounded p-2 text-on-surface focus:border-primary focus:outline-none text-body-md"
        />
      </label>
      <div className="flex items-center gap-2 self-end">
        <button type="button" onClick={copy} className={smallButtonCls}>
          Copy link
        </button>
        <button type="button" disabled={isBusy} onClick={onCancel} className={smallButtonCls}>
          Cancel invite
        </button>
      </div>
    </li>
  );
}

function EndLinkDialog({
  shop,
  onClose,
  onConfirm,
}: {
  shop: Linked | null;
  onClose: () => void;
  onConfirm: (linkId: string) => void;
}) {
  return (
    <AlertDialog open={shop !== null} onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>End the link with {shop?.name}?</AlertDialogTitle>
          <AlertDialogDescription>
            Both shops keep all their records. To link again, you'll need a new invite.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep link</AlertDialogCancel>
          <AlertDialogAction onClick={() => shop && onConfirm(shop.linkId)}>
            End link
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
