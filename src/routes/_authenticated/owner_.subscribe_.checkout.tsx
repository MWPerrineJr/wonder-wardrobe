import { queryOptions, useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, Navigate } from "@tanstack/react-router";

import { AccountNav } from "@/components/account-nav";
import { PaymentTestModeBanner } from "@/components/payment-test-banner";
import { PlanCheckout } from "@/components/plan-checkout";
import { getBillingStatus } from "@/lib/billing.functions";
import type { BillingCycle } from "@/lib/legal";
import { hasCurrentPlan } from "@/lib/plan-summary";
import { barbersLabel, cycleForPriceId, planPriceLabel } from "@/lib/pricing";
import { getMyShops } from "@/lib/shops.functions";
import { getStripeEnvironment } from "@/lib/stripe";

const myShopsQuery = queryOptions({
  queryKey: ["owner", "shops"],
  queryFn: () => getMyShops(),
});

export const Route = createFileRoute("/_authenticated/owner_/subscribe_/checkout")({
  staticData: { sitemap: false },
  validateSearch: (s: Record<string, unknown>): { shop?: string; price?: string } => ({
    shop: typeof s.shop === "string" ? s.shop : undefined,
    price: typeof s.price === "string" ? s.price : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Checkout — The Standing Chair" },
      { name: "description", content: "Start your shop's plan." },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(myShopsQuery),
  errorComponent: ({ error }) => (
    <div className="min-h-screen flex items-center justify-center p-8 text-on-surface bg-background">
      <div>
        <h1 className="font-headline-md text-headline-md mb-2">Something went wrong</h1>
        <p className="text-on-surface-variant">{(error as Error).message}</p>
      </div>
    </div>
  ),
  component: CheckoutPage,
});

function CheckoutPage() {
  const search = Route.useSearch();
  const { data: shops } = useSuspenseQuery(myShopsQuery);
  const shop = shops.find((s) => s.id === search.shop);
  const cycle = cycleForPriceId(search.price ?? null);

  if (!shop || !cycle) {
    return <Navigate to="/owner/subscribe" search={{ shop: shop?.id }} replace />;
  }

  return (
    <div className="bg-background text-on-background font-body-md min-h-screen">
      <PaymentTestModeBanner />
      <header className="border-b border-border-subtle bg-surface">
        <div className="max-w-container-max mx-auto px-margin-mobile md:px-margin-desktop py-4 flex items-center justify-between gap-4">
          <Link to="/" className="font-headline-md text-headline-md text-primary tracking-tight">
            The Standing Chair
          </Link>
          <AccountNav />
        </div>
      </header>

      <main className="max-w-3xl mx-auto p-margin-mobile md:p-margin-desktop flex flex-col gap-6">
        <Link
          to="/owner/subscribe"
          search={{ shop: shop.id }}
          className="text-label-md text-on-surface-variant hover:text-primary underline self-start"
        >
          Back to plans
        </Link>
        <div>
          <h1 className="font-headline-lg-mobile md:font-headline-lg text-headline-lg-mobile md:text-headline-lg text-on-surface">
            Start your plan
          </h1>
          <p className="text-on-surface-variant text-body-md">{shop.name}</p>
        </div>
        <CheckoutForShop shopId={shop.id} cycle={cycle} />
      </main>
    </div>
  );
}

/** The total and the card form, once we know the shop has no plan to pay for twice. */
function CheckoutForShop({ shopId, cycle }: { shopId: string; cycle: BillingCycle }) {
  const { data: status, error } = useQuery({
    queryKey: ["owner", "billing", shopId],
    queryFn: () => getBillingStatus({ data: { shopId, environment: getStripeEnvironment() } }),
  });

  if (error) {
    return (
      <div role="alert" className="text-body-md text-on-surface">
        <p className="font-bold">
          Your shop's plan couldn't be checked, so payment hasn't started.
        </p>
        <p className="text-on-surface-variant">{error.message}</p>
      </div>
    );
  }
  if (!status) return <p className="text-body-md text-on-surface-variant">Loading…</p>;
  if (status.lifetime || hasCurrentPlan(status.status)) {
    return <Navigate to="/owner/subscribe" search={{ shop: shopId }} replace />;
  }
  return (
    <>
      <div>
        <p className="font-headline-md text-headline-md text-on-surface">
          {planPriceLabel(cycle, status.barbers)}
        </p>
        <p className="text-body-md text-on-surface-variant">
          {barbersLabel(status.barbers)} at {planPriceLabel(cycle, 1)} each, before tax
        </p>
      </div>
      <PlanCheckout
        // Agreeing to one total doesn't carry over to another total or shop.
        key={`${shopId}-${cycle}-${status.barbers}`}
        shopId={shopId}
        cycle={cycle}
        barbers={status.barbers}
        trialDaysLeft={status.signupTrialDaysLeft}
      />
    </>
  );
}
