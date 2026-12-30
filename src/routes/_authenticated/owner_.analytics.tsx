import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { CatchBoundary, createFileRoute, Link } from "@tanstack/react-router";
import { Suspense, useState } from "react";

import { AccountNav } from "@/components/account-nav";
import { AnalyticsUpgradePanel, ManageBillingButton } from "@/components/analytics-upgrade-panel";
import { RetentionPanel, SurveyPanel, UtilizationHeatmap } from "@/components/analytics/charts";
import { ClientReturn } from "@/components/analytics/client-return";
import { AnalyticsInsights } from "@/components/analytics/insights";
import { KeptLostChart } from "@/components/analytics/kept-lost-chart";
import { MoneyChart } from "@/components/analytics/money-chart";
import { RangePicker } from "@/components/analytics/range-picker";
import { ProviderPerformance, ServicePerformance } from "@/components/analytics/sales-tables";
import { KpiCard, money, pct } from "@/components/analytics/shared";
import { ThisWeek } from "@/components/analytics/this-week";
import { DownloadButton } from "@/components/download-button";
import { PaymentTestModeBanner } from "@/components/payment-test-banner";
import { getShopAnalytics } from "@/lib/analytics.functions";
import { analyticsCsv, analyticsFileName } from "@/lib/analytics-csv";
import type { AnalyticsPeriod } from "@/lib/analytics-range";
import { toShopDate } from "@/lib/booking-time";
import { getMyShops } from "@/lib/shops.functions";
import { getStripeEnvironment } from "@/lib/stripe";

const myShopsQuery = queryOptions({
  queryKey: ["owner", "shops"],
  queryFn: () => getMyShops(),
});

export const Route = createFileRoute("/_authenticated/owner_/analytics")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Business Analytics — The Standing Chair" },
      {
        name: "description",
        content:
          "Track revenue, bookings, service and provider performance, survey ratings and capacity for your business.",
      },
      { property: "og:title", content: "Business Analytics — The Standing Chair" },
      {
        property: "og:description",
        content: "Revenue, bookings, provider performance and survey insights for your business.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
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
  notFoundComponent: () => <div className="p-8 text-on-surface">Not found.</div>,
  component: AnalyticsPage,
});

function AnalyticsPage() {
  const { data: shops } = useSuspenseQuery(myShopsQuery);
  const [selectedId, setSelectedId] = useState<string | null>(shops[0]?.id ?? null);
  const [period, setPeriod] = useState<AnalyticsPeriod>({ days: 30 });

  if (shops.length === 0) {
    return (
      <div className="min-h-screen bg-background text-on-background flex items-center justify-center px-4">
        <div className="max-w-md text-center flex flex-col gap-4">
          <h1 className="font-headline-lg-mobile text-headline-lg-mobile text-on-surface">
            You don't have a shop yet
          </h1>
          <Link
            to="/onboarding/owner"
            className="mx-auto bg-primary text-on-primary font-label-md text-label-md px-6 py-3 rounded-lg font-bold hover:bg-primary/90 transition-all"
          >
            Set up your shop
          </Link>
        </div>
      </div>
    );
  }

  const selected = shops.find((s) => s.id === selectedId) ?? shops[0];

  return (
    <div className="bg-background text-on-background font-body-md min-h-screen">
      <PaymentTestModeBanner />
      <header className="border-b border-border-subtle bg-surface">
        <div className="max-w-container-max mx-auto px-margin-mobile md:px-margin-desktop py-4 flex items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-6">
            <Link to="/" className="font-headline-md text-headline-md text-primary tracking-tight">
              The Standing Chair
            </Link>
            <nav className="hidden md:flex flex-wrap items-center gap-x-4 gap-y-2 text-label-md">
              <Link to="/owner" className="text-on-surface-variant hover:text-on-surface">
                Dashboard
              </Link>
              <Link to="/owner/analytics" className="text-primary font-semibold">
                Analytics
              </Link>
              <Link to="/owner/feedback" className="text-on-surface-variant hover:text-on-surface">
                Feedback
              </Link>
              <Link to="/owner/support" className="text-on-surface-variant hover:text-on-surface">
                Support
              </Link>
              <Link to="/owner/subscribe" className="text-on-surface-variant hover:text-on-surface">
                Billing
              </Link>
            </nav>
          </div>
          <AccountNav />
        </div>
      </header>

      <main className="max-w-container-max mx-auto p-margin-mobile md:p-margin-desktop flex flex-col gap-6">
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
          <div>
            <h1 className="font-headline-lg-mobile md:font-headline-lg text-headline-lg-mobile md:text-headline-lg text-on-surface">
              Business Analytics
            </h1>
            <p className="text-on-surface-variant text-body-md mt-1">
              This month, the week ahead and your numbers for {selected.name}.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {shops.length > 1 && (
              <select
                value={selected.id}
                onChange={(e) => setSelectedId(e.target.value)}
                className="bg-surface border border-border-subtle rounded-lg px-3 py-2 text-on-surface focus:border-primary focus:outline-none"
              >
                {shops.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        <ThisWeek key={selected.id} shop={selected} />

        <div className="flex flex-wrap items-start justify-between gap-3 mt-4">
          <h2 className="font-headline-md text-headline-md text-on-surface">Your numbers</h2>
          <RangePicker
            period={period}
            today={toShopDate(new Date(), selected.timezone)}
            onChoose={setPeriod}
          />
        </div>
        <CatchBoundary
          getResetKey={() => `${selected.id}-${JSON.stringify(period)}`}
          errorComponent={({ error }) => (
            <p className="text-on-surface-variant">
              Your numbers couldn't load: {(error as Error).message}
            </p>
          )}
        >
          <Suspense fallback={<p className="text-on-surface-variant">Loading your numbers…</p>}>
            <AnalyticsContent shopId={selected.id} timeZone={selected.timezone} period={period} />
          </Suspense>
        </CatchBoundary>
        <ClientReturn key={`return-${selected.id}`} shopId={selected.id} />
      </main>
    </div>
  );
}

function AnalyticsContent({
  shopId,
  timeZone,
  period,
}: {
  shopId: string;
  timeZone: string;
  period: AnalyticsPeriod;
}) {
  const { data } = useSuspenseQuery(
    queryOptions({
      queryKey: ["owner", "analytics", shopId, period],
      queryFn: () =>
        getShopAnalytics({ data: { shopId, ...period, environment: getStripeEnvironment() } }),
    }),
  );

  if (data.locked) {
    return <AnalyticsUpgradePanel shopId={shopId} />;
  }

  const { kpis, series, lost, services, products, providers, surveys, utilization, retention } =
    data;

  return (
    <>
      <div className="self-start md:self-end">
        <DownloadButton
          label="Download these numbers"
          fileName={analyticsFileName(data, timeZone)}
          emptyMessage="There are no sales in these dates to download."
          load={async () => analyticsCsv(data, timeZone)}
        />
      </div>
      {"days" in period ? (
        <AnalyticsInsights shopId={shopId} days={period.days} />
      ) : (
        <p className="text-label-sm text-on-surface-variant">
          The AI briefing covers the set periods only, not dates you choose.
        </p>
      )}

      <section className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <KpiCard
          label="Booked revenue"
          value={money(kpis.revenueBookedCents.current)}
          trend={kpis.revenueBookedCents}
        />
        <KpiCard
          label="Received"
          value={money(kpis.revenueCollectedCents.current)}
          trend={kpis.revenueCollectedCents}
          hint="Online and at checkout"
        />
        <KpiCard
          label="Appointments"
          value={String(kpis.appointments.current)}
          trend={kpis.appointments}
        />
        <KpiCard
          label="Avg ticket"
          value={money(kpis.avgTicketCents.current)}
          trend={kpis.avgTicketCents}
        />
        <KpiCard
          label="Completion rate"
          value={pct(kpis.completionRate.current, 0)}
          trend={kpis.completionRate}
        />
        <KpiCard
          label="Avg rating"
          value={kpis.avgRating.current === 0 ? "—" : kpis.avgRating.current.toFixed(2)}
          // No survey responses in a period isn't a rating drop, so only compare
          // when both periods actually have ratings.
          trend={
            kpis.avgRating.current > 0 && kpis.avgRating.previous > 0 ? kpis.avgRating : undefined
          }
          hint={
            kpis.avgRating.current === 0 ? "No ratings yet" : "No ratings in the previous period"
          }
        />
      </section>

      <MoneyChart series={series} range={data.range} received={kpis.revenueCollectedCents} />
      <KeptLostChart series={series} lost={lost} />

      <RetentionPanel retention={retention} />

      <ServicePerformance services={services} products={products} />
      <ProviderPerformance providers={providers} />

      <div className="grid grid-cols-1 gap-gutter lg:grid-cols-2">
        <SurveyPanel surveys={surveys} />
        <UtilizationHeatmap utilization={utilization} />
      </div>

      <div className="flex justify-end">
        <ManageBillingButton shopId={shopId} />
      </div>
    </>
  );
}
