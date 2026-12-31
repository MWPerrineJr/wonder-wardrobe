import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";

import { AutoRenewSwitch } from "@/components/auto-renew-switch";
import { getBillingStatus } from "@/lib/billing.functions";
import { hasCurrentPlan, inFreeWindow, planSummary } from "@/lib/plan-summary";
import { cycleForPriceId, planPriceLabel } from "@/lib/pricing";
import { getStripeEnvironment } from "@/lib/stripe";

const formatDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString(undefined, { dateStyle: "long" }) : null;

/** The shop's own plan, shown beside client payments. Choosing a plan happens on Billing. */
export function YourPlan({ shopId }: { shopId: string }) {
  // Same key as the plan gate and Billing, so all three read one cached status.
  const { data: status, isError } = useQuery({
    queryKey: ["owner", "billing", shopId],
    queryFn: () => getBillingStatus({ data: { shopId, environment: getStripeEnvironment() } }),
  });
  const cycle = cycleForPriceId(status?.priceId ?? null);
  const summary = status
    ? planSummary({
        ...status,
        endsOn: formatDate(status.currentPeriodEnd),
        freeUntil: inFreeWindow(status) ? formatDate(status.freeUntil) : null,
        priceLabel: cycle && planPriceLabel(cycle, status.barbers),
      })
    : null;

  return (
    <section
      aria-labelledby="your-plan"
      className="bg-surface border border-border-subtle rounded-xl p-6 flex flex-wrap items-center justify-between gap-4 shadow-sm"
    >
      <div className="flex flex-col gap-1">
        <h2 id="your-plan" className="font-headline-md text-headline-md text-on-surface">
          Your plan
        </h2>
        {summary ? (
          <>
            <p className="text-body-md text-on-surface">{summary.status}</p>
            {summary.detail && (
              <p className="text-body-md text-on-surface-variant">{summary.detail}</p>
            )}
          </>
        ) : (
          <p className="text-body-md text-on-surface-variant">
            {isError ? "Your plan couldn't be loaded. Open Billing to see it." : "Loading…"}
          </p>
        )}
        {status && !status.lifetime && hasCurrentPlan(status.status) && (
          <div className="mt-2">
            <AutoRenewSwitch
              shopId={shopId}
              autoRenewOn={!status.cancelAtPeriodEnd}
              endsOn={formatDate(status.currentPeriodEnd)}
            />
          </div>
        )}
      </div>
      <Link
        to="/owner/subscribe"
        search={{ shop: shopId }}
        className="border border-border-subtle text-on-surface rounded-lg px-4 py-2 font-label-md hover:border-primary"
      >
        Manage billing
      </Link>
    </section>
  );
}
