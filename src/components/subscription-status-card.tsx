import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { ManageBillingButton } from "@/components/analytics-upgrade-panel";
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
import { Button } from "@/components/ui/button";
import { cancelSubscription, type BillingStatus } from "@/lib/billing.functions";
import { SHOP_DELETION_GRACE_DAYS } from "@/lib/legal";
import { PLAN_TIERS, getStripeEnvironment, tierForPriceId } from "@/lib/stripe";

const formatDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString(undefined, { dateStyle: "long" }) : null;

const STATUS_COPY: Record<string, string> = {
  trialing: "Free trial — 90 days from shop signup",
  active: "Active",
  past_due: "Payment failed — retrying",
  canceled: "Canceled",
  unpaid: "Unpaid",
  paused: "Paused",
};

/** Subscription summary with an in-app cancel (and resume) control. */
export function SubscriptionStatusCard({
  shopId,
  status,
}: {
  shopId: string;
  status: BillingStatus;
}) {
  const [confirming, setConfirming] = useState(false);
  const queryClient = useQueryClient();

  const mutate = useMutation({
    mutationFn: async (resume: boolean) => {
      const result = await cancelSubscription({
        data: { shopId, environment: getStripeEnvironment(), resume },
      });
      if ("error" in result) throw new Error(result.error);
      return result;
    },
    onSuccess: (result) => {
      toast.success(
        result.cancelAtPeriodEnd
          ? "Auto-renew is off. You won't be charged again; access stays until the end of the paid term."
          : "Auto-renew is back on. Your plan will renew as normal.",
      );
      void queryClient.invalidateQueries({ queryKey: ["owner", "billing", shopId] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const cancellable = ["trialing", "active", "past_due"].includes(status.status ?? "");
  if (!status.status || (!cancellable && !status.cancelAtPeriodEnd)) return null;

  const tierId = tierForPriceId(status.priceId);
  const tier = PLAN_TIERS.find((t) => t.id === tierId);
  const yearly = status.priceId?.endsWith("_yearly");
  const endsOn = formatDate(status.currentPeriodEnd);
  const priceLabel = tier ? (yearly ? tier.yearlyLabel : tier.monthlyLabel) : null;
  const autoRenewOn = !status.cancelAtPeriodEnd;

  return (
    <div className="bg-surface border border-border-subtle rounded-xl p-6 shadow-sm flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-label-md text-on-surface-variant uppercase tracking-wide">
            Your subscription
          </p>
          <p className="font-headline-md text-headline-md text-on-surface">
            {tier ? `${tier.name} plan` : "Your plan"}
            {tier ? ` — ${yearly ? tier.yearlyLabel : tier.monthlyLabel}` : ""}
          </p>
          <p className="text-label-sm text-on-surface-variant">
            {STATUS_COPY[status.status] ?? status.status}
            {renewalLine({
              autoRenewOn,
              endsOn,
              priceLabel,
              trialing: status.status === "trialing",
            })}
          </p>
        </div>
        <span
          className={`text-label-sm rounded-full px-3 py-1 ${
            status.cancelAtPeriodEnd
              ? "bg-on-surface/10 text-on-surface-variant"
              : "bg-primary/10 text-primary"
          }`}
        >
          {autoRenewOn ? "Auto-renew on" : "Auto-renew off"}
        </span>
      </div>

      {status.status === "past_due" && (
        <p className="text-body-md text-on-surface-variant">
          Your last payment didn't go through. Update your card under Manage billing — access stays
          on while we retry.
        </p>
      )}

      {status.cancelAtPeriodEnd ? (
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <p className="text-body-md text-on-surface-variant flex-1">
            Your shop page, bookings, surveys and analytics stay available
            {endsOn ? ` until ${endsOn}` : " until the end of this term"}. Then your shop goes
            offline, and it is deleted {SHOP_DELETION_GRACE_DAYS} days later unless you choose a
            plan again.
          </p>
          <Button
            className="font-bold"
            disabled={mutate.isPending}
            onClick={() => mutate.mutate(true)}
          >
            {mutate.isPending ? "Working…" : "Turn auto-renew back on"}
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-4">
          <Button variant="outline" onClick={() => setConfirming(true)} disabled={mutate.isPending}>
            Turn off auto-renew
          </Button>
          <ManageBillingButton shopId={shopId} label="Manage billing, card and invoices" />
        </div>
      )}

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
            <AlertDialogAction onClick={() => mutate.mutate(false)}>
              Turn off auto-renew
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/** "Auto-renew on" detail: when the next charge happens, or when access ends. */
function renewalLine(input: {
  autoRenewOn: boolean;
  endsOn: string | null;
  priceLabel: string | null;
  trialing: boolean;
}): string {
  const { autoRenewOn, endsOn, priceLabel, trialing } = input;
  if (!endsOn) return "";
  if (!autoRenewOn) return ` · Ends on ${endsOn}, no further charges`;
  const price = priceLabel ? ` at ${priceLabel}` : "";
  return trialing ? ` · Trial ends ${endsOn}, then renews${price}` : ` · Renews ${endsOn}${price}`;
}
