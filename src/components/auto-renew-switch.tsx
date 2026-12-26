import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useId, useState } from "react";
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
import { Switch } from "@/components/ui/switch";
import { cancelSubscription } from "@/lib/billing.functions";
import { SHOP_DELETION_GRACE_DAYS } from "@/lib/legal";
import { getStripeEnvironment } from "@/lib/stripe";

/** Turns auto-renew off (after asking) and back on, for a shop whose plan is running. */
export function AutoRenewSwitch({
  shopId,
  autoRenewOn,
  endsOn,
}: {
  shopId: string;
  autoRenewOn: boolean;
  /** The end of the current term, as the owner reads it. */
  endsOn: string | null;
}) {
  const switchId = useId();
  const [confirming, setConfirming] = useState(false);
  const queryClient = useQueryClient();

  const setAutoRenew = useMutation({
    mutationFn: async (turnOn: boolean) => {
      const result = await cancelSubscription({
        data: { shopId, environment: getStripeEnvironment(), resume: turnOn },
      });
      if ("error" in result) throw new Error(result.error);
      return result;
    },
    onSuccess: async (result) => {
      toast.success(
        result.cancelAtPeriodEnd
          ? "Auto-renew is off. You won't be charged again; access stays until the end of the paid term."
          : "Auto-renew is back on. Your plan will renew as normal.",
      );
      // Waiting for this keeps the switch disabled until it shows the new setting.
      await queryClient.invalidateQueries({ queryKey: ["owner", "billing", shopId] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="flex items-center gap-3">
      <Switch
        id={switchId}
        checked={autoRenewOn}
        disabled={setAutoRenew.isPending}
        onCheckedChange={(turnOn) => (turnOn ? setAutoRenew.mutate(true) : setConfirming(true))}
      />
      <label htmlFor={switchId} className="text-body-md text-on-surface cursor-pointer">
        Auto-renew
      </label>
      <span className="text-body-md text-on-surface-variant">
        {setAutoRenew.isPending ? "Saving…" : autoRenewOn ? "On" : "Off"}
      </span>
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Turn off auto-renew?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="flex flex-col gap-2 text-left">
                <span>
                  You won't be charged again, and payments already made aren't refunded. Your shop
                  and every feature stay available{" "}
                  {endsOn ? `until ${endsOn}` : "until the end of the paid term"} — nothing is cut
                  off mid-term.
                </span>
                <span>
                  When the term ends, your shop page and booking link go offline right away, and the
                  shop and its data are deleted {SHOP_DELETION_GRACE_DAYS} days later. You can turn
                  auto-renew back on any time before then.
                </span>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep auto-renew on</AlertDialogCancel>
            <AlertDialogAction onClick={() => setAutoRenew.mutate(false)}>
              Turn off auto-renew
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
