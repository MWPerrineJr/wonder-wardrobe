import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { AnalyticsUpgradePanel } from "@/components/analytics-upgrade-panel";
import { Button } from "@/components/ui/button";
import { getBillingStatus } from "@/lib/billing.functions";
import { hasCurrentPlan } from "@/lib/plan-summary";
import { getStripeEnvironment } from "@/lib/stripe";

const CHECK_EVERY_MS = 3_000;
const GIVE_UP_AFTER_MS = 60_000;

/**
 * Billing right after payment. The plan starts when Stripe's message arrives, which can be
 * after the owner does, so the plans stay hidden until then: choosing one would pay twice.
 */
export function PlanAfterPayment({
  shopId,
  alreadyPaid,
}: {
  shopId: string;
  /** The owner tried to pay again, and the server found the plan they had already started. */
  alreadyPaid: boolean;
}) {
  const [gaveUp, setGaveUp] = useState(false);
  const {
    data: status,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ["owner", "billing", shopId],
    queryFn: () => getBillingStatus({ data: { shopId, environment: getStripeEnvironment() } }),
    refetchInterval: (query) =>
      gaveUp || hasCurrentPlan(query.state.data?.status) ? false : CHECK_EVERY_MS,
  });

  useEffect(() => {
    const timer = setTimeout(() => setGaveUp(true), GIVE_UP_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);

  if (status && (status.lifetime || hasCurrentPlan(status.status))) {
    return <AnalyticsUpgradePanel shopId={shopId} />;
  }

  return (
    <section
      aria-live="polite"
      className="bg-surface border border-border-subtle rounded-xl p-8 shadow-sm flex flex-col items-center text-center gap-3"
    >
      <h2 className="font-headline-md text-headline-md text-on-surface">
        {gaveUp ? "Your plan isn't showing yet" : "Setting up your plan…"}
      </h2>
      {gaveUp ? (
        <>
          <p className="text-on-surface-variant text-body-md max-w-xl">
            We haven't had Stripe's confirmation yet. Please don't pay again. Check again in a few
            minutes, and if your plan still isn't here, contact us and we'll sort it out.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <Button onClick={() => void refetch()} disabled={isFetching}>
              Check again
            </Button>
            <Link to="/owner/contact" className="text-label-md text-primary underline">
              Contact us
            </Link>
          </div>
        </>
      ) : (
        <p className="text-on-surface-variant text-body-md max-w-xl">
          {alreadyPaid &&
            "You've already started a plan for this shop, so there's nothing more to pay. "}
          This usually takes a few seconds. Keep this page open.
        </p>
      )}
    </section>
  );
}
