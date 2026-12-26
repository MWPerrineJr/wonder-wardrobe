import { queryOptions, useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, Navigate } from "@tanstack/react-router";

import { AccountNav } from "@/components/account-nav";
import { PaymentTestModeBanner } from "@/components/payment-test-banner";
import { PlanCheckout } from "@/components/plan-checkout";
import { getBillingStatus } from "@/lib/billing.functions";
import { hasCurrentPlan } from "@/lib/plan-summary";
import { getMyShops } from "@/lib/shops.functions";
import { getStripeEnvironment, planForPriceId, type AnalyticsPriceId } from "@/lib/stripe";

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
  const plan = planForPriceId(search.price ?? null);

  if (!shop || !plan) {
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
            {plan.tier.name} plan
          </h1>
          <p className="text-on-surface text-body-md mt-1">{plan.priceLabel}</p>
          <p className="text-on-surface-variant text-body-md">{shop.name}</p>
        </div>
        <CheckoutForShop shopId={shop.id} priceId={plan.priceId} />
      </main>
    </div>
  );
}

/** The card form, once we know the shop has no plan to pay for twice. */
function CheckoutForShop({ shopId, priceId }: { shopId: string; priceId: AnalyticsPriceId }) {
  const { data: status, isError } = useQuery({
    queryKey: ["owner", "billing", shopId],
    queryFn: () => getBillingStatus({ data: { shopId, environment: getStripeEnvironment() } }),
  });

  if (isError) {
    return (
      <p className="text-body-md text-on-surface-variant">
        Your shop's plan couldn't be checked, so payment hasn't started. Refresh the page.
      </p>
    );
  }
  if (!status) return <p className="text-body-md text-on-surface-variant">Loading…</p>;
  if (status.lifetime || hasCurrentPlan(status.status)) {
    return <Navigate to="/owner/subscribe" search={{ shop: shopId }} replace />;
  }
  return (
    <PlanCheckout
      // Agreeing to one plan's terms doesn't carry over to another plan or shop.
      key={`${shopId}-${priceId}`}
      shopId={shopId}
      priceId={priceId}
      trialDaysLeft={status.signupTrialDaysLeft}
    />
  );
}
