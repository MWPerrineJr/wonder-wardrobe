import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { AnalyticsUpgradePanel } from "@/components/analytics-upgrade-panel";
import { OfflinePhoneMoneyOwed } from "@/components/phone-money-owed";
import { getBillingStatus } from "@/lib/billing.functions";
import { inFreeWindow } from "@/lib/plan-summary";
import { getStripeEnvironment } from "@/lib/stripe";

const OFFLINE_ACTIONS_ID = "your-records";

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { dateStyle: "long" });

/**
 * The owner dashboard for one shop: only the plan picker and offlineActions when
 * the shop is offline (the Cancellation Policy says the dashboard is locked), and a
 * reminder banner while a pre-paid-only shop is in its free notice window.
 * The public page and bookings are enforced in the database, not here.
 */
export function ShopPlanGate({
  shopId,
  offlineActions,
  children,
}: {
  shopId: string;
  /** What an owner can still do while the rest of the dashboard is locked. */
  offlineActions: ReactNode;
  children: ReactNode;
}) {
  // Same key as the upgrade panel, so both read one cached status.
  const { data: status } = useQuery({
    queryKey: ["owner", "billing", shopId],
    queryFn: () => getBillingStatus({ data: { shopId, environment: getStripeEnvironment() } }),
  });

  if (status && !status.shopLive) {
    return (
      <section className="flex flex-col gap-6">
        <div className="bg-surface border-2 border-error/40 rounded-xl p-6 flex flex-col gap-2">
          <h2 className="font-headline-md text-headline-md text-on-surface">
            Your shop is offline
          </h2>
          <p className="text-body-md text-on-surface-variant">
            Customers can't see your shop page or book with you right now. Choose a plan to put your
            shop back online with everything as you left it. See the{" "}
            <Link to="/cancellation" className="text-primary underline">
              Cancellation Policy
            </Link>{" "}
            for how long an offline shop is kept.
          </p>
          {/* The plans fill several phone screens before the downloads. */}
          <a href={`#${OFFLINE_ACTIONS_ID}`} className="self-start text-primary underline">
            Download your records
          </a>
        </div>
        <OfflinePhoneMoneyOwed shopId={shopId} />
        <AnalyticsUpgradePanel shopId={shopId} />
        <div id={OFFLINE_ACTIONS_ID}>{offlineActions}</div>
      </section>
    );
  }

  return (
    <>
      {status && inFreeWindow(status) && status.freeUntil && (
        <div className="bg-primary/10 border border-primary/30 rounded-xl p-4 flex flex-wrap items-center gap-3 mb-6">
          <p className="text-body-md text-on-surface flex-1">
            Your shop stays live free until <strong>{formatDate(status.freeUntil)}</strong>. Choose
            a plan to keep it live after that; you won't be charged before that date.
          </p>
          <Link
            to="/owner/subscribe"
            search={{ shop: shopId }}
            className="bg-primary text-on-primary rounded-lg px-4 py-2 font-label-md font-bold"
          >
            Choose a plan
          </Link>
        </div>
      )}
      {children}
    </>
  );
}
