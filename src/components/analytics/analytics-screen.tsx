import { useSuspenseQuery } from "@tanstack/react-query";
import { CatchBoundary } from "@tanstack/react-router";
import { Suspense, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { analyticsQuery } from "@/components/analytics/analytics-query";
import { ClientReturn } from "@/components/analytics/client-return";
import { HoursChart } from "@/components/analytics/hours-chart";
import { AnalyticsInsights } from "@/components/analytics/insights";
import { KeptLostChart } from "@/components/analytics/kept-lost-chart";
import { MoneyChart } from "@/components/analytics/money-chart";
import { RangePicker } from "@/components/analytics/range-picker";
import { RatingsPanel } from "@/components/analytics/ratings";
import { ProviderPerformance, ServicePerformance } from "@/components/analytics/sales-tables";
import { KpiCard, money, pct } from "@/components/analytics/shared";
import { ThisWeek } from "@/components/analytics/this-week";
import { DownloadButton } from "@/components/download-button";
import { useShopData } from "@/hooks/use-shop-data";
import { analyticsCsv, analyticsFileName } from "@/lib/analytics-csv";
import type { AnalyticsPeriod } from "@/lib/analytics-range";
import { toShopDate } from "@/lib/booking-time";

/** Everything on the analytics page below its title (R9). The demo shows it too (R35). */
export function AnalyticsScreen({
  shop,
  noPlan = null,
  footer = null,
}: {
  shop: { id: string; name: string; slug: string; timezone: string };
  /** Shown in place of the numbers when the shop has no plan. */
  noPlan?: ReactNode;
  footer?: ReactNode;
}) {
  const [period, setPeriod] = useState<AnalyticsPeriod>({ days: 30 });
  return (
    <>
      <ThisWeek key={shop.id} shop={shop} />

      <div className="flex flex-wrap items-start justify-between gap-3 mt-4">
        <h2 className="font-headline-md text-headline-md text-on-surface">Your numbers</h2>
        <RangePicker
          period={period}
          today={toShopDate(new Date(), shop.timezone)}
          onChoose={setPeriod}
        />
      </div>
      <CatchBoundary
        getResetKey={() => `${shop.id}-${JSON.stringify(period)}`}
        errorComponent={({ error }) => (
          <p className="text-on-surface-variant">
            Your numbers couldn't load: {(error as Error).message}
          </p>
        )}
      >
        <Suspense fallback={<p className="text-on-surface-variant">Loading your numbers…</p>}>
          <Numbers
            shopId={shop.id}
            timeZone={shop.timezone}
            period={period}
            noPlan={noPlan}
            footer={footer}
          />
        </Suspense>
      </CatchBoundary>
      <ClientReturn key={`return-${shop.id}`} shopId={shop.id} period={period} />
    </>
  );
}

function Numbers({
  shopId,
  timeZone,
  period,
  noPlan,
  footer,
}: {
  shopId: string;
  timeZone: string;
  period: AnalyticsPeriod;
  noPlan: ReactNode;
  footer: ReactNode;
}) {
  const shopData = useShopData();
  const { data } = useSuspenseQuery(analyticsQuery(shopData, shopId, period));

  if (data.locked) {
    return noPlan;
  }

  const { kpis, series, lost, services, products, providers, surveys, utilization } = data;
  const keptAppointments = series.reduce((sum, day) => sum + day.completed + day.confirmed, 0);

  return (
    <>
      <div className="self-start md:self-end">
        <DownloadButton
          label="Download these numbers"
          fileName={`${shopData.isSample ? "sample-" : ""}${analyticsFileName(data, timeZone)}`}
          emptyMessage="There are no sales in these dates to download."
          load={async () => {
            if (shopData.isSample) toast("This is a demo, so the file has made-up numbers.");
            return analyticsCsv(data, timeZone);
          }}
        />
      </div>
      {"days" in period ? (
        <AnalyticsInsights shopId={shopId} days={period.days} />
      ) : (
        <p className="text-label-sm text-on-surface-variant">
          The AI briefing covers the set periods only, not dates you choose.
        </p>
      )}

      <section id="totals" className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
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

      <ServicePerformance services={services} products={products} />
      <ProviderPerformance providers={providers} />

      <div className="grid grid-cols-1 gap-gutter lg:grid-cols-2">
        <HoursChart utilization={utilization} keptAppointments={keptAppointments} />
        <RatingsPanel surveys={surveys} />
      </div>

      {footer}
    </>
  );
}
