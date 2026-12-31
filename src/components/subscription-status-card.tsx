import { ManageBillingButton } from "@/components/analytics-upgrade-panel";
import { AutoRenewSwitch } from "@/components/auto-renew-switch";
import type { BillingStatus } from "@/lib/billing.functions";
import { SHOP_DELETION_GRACE_DAYS } from "@/lib/legal";
import { hasCurrentPlan, planSummary } from "@/lib/plan-summary";
import { barbersLabel, cycleForPriceId, planPriceLabel } from "@/lib/pricing";

const formatDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString(undefined, { dateStyle: "long" }) : null;

/** Subscription summary with the auto-renew switch and the way to Stripe's portal. */
export function SubscriptionStatusCard({
  shopId,
  status,
}: {
  shopId: string;
  status: BillingStatus;
}) {
  if (!hasCurrentPlan(status.status)) return null;

  const cycle = cycleForPriceId(status.priceId);
  const priceLabel = cycle && planPriceLabel(cycle, status.barbers);
  const endsOn = formatDate(status.currentPeriodEnd);
  // Lifetime access has its own panel; this card is about the subscription on file.
  const summary = planSummary({
    ...status,
    lifetime: false,
    endsOn,
    freeUntil: null,
    priceLabel,
  });

  return (
    <div className="bg-surface border border-border-subtle rounded-xl p-6 shadow-sm flex flex-col gap-4">
      <div>
        <p className="text-label-md text-on-surface-variant uppercase tracking-wide">
          Your subscription
        </p>
        <p className="font-headline-md text-headline-md text-on-surface">
          {priceLabel ? `${barbersLabel(status.barbers)}: ${priceLabel}` : "Your plan"}
        </p>
        <p className="text-label-sm text-on-surface-variant">
          {summary.status}
          {summary.detail && ` · ${summary.detail}`}
        </p>
      </div>

      {status.status === "past_due" && (
        <p className="text-body-md text-on-surface-variant">
          Your last payment didn't go through. Update your card under Manage billing — access stays
          on while we retry.
        </p>
      )}

      <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
        <AutoRenewSwitch shopId={shopId} autoRenewOn={!status.cancelAtPeriodEnd} endsOn={endsOn} />
        <ManageBillingButton shopId={shopId} label="Manage billing, card and invoices" />
      </div>

      {status.cancelAtPeriodEnd && (
        <p className="text-body-md text-on-surface-variant">
          Your shop page, bookings, surveys and analytics stay available
          {endsOn ? ` until ${endsOn}` : " until the end of this term"}. Then your shop goes
          offline, and it is deleted {SHOP_DELETION_GRACE_DAYS} days later unless you choose a plan
          again.
        </p>
      )}
    </div>
  );
}
