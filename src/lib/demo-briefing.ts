/**
 * The briefing in the demo (spec R35). A person wrote the sentences and the sample shop's own
 * figures fill them in, so it agrees with the page and never asks the AI service.
 */
import type { AnalyticsBriefing, InsightDriver } from "./analytics-insights-types.ts";
import type { ShopAnalytics, TrendValue } from "./analytics-types.ts";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const STEADY_PCT = 2;

const dollars = (cents: number): string => `$${Math.round(cents / 100).toLocaleString("en-US")}`;

const hourName = (hour: number): string => `${hour % 12 || 12} ${hour < 12 ? "am" : "pm"}`;

/** "up 12% on the period before", or null when there was nothing before. */
function change({ current, previous }: TrendValue): { pct: number; text: string } | null {
  if (previous === 0) return null;
  const pct = Math.round(((current - previous) / previous) * 100);
  if (Math.abs(pct) < STEADY_PCT) return { pct: 0, text: "about the same as the period before" };
  return { pct, text: `${pct > 0 ? "up" : "down"} ${Math.abs(pct)}% on the period before` };
}

export function sampleBriefing(analytics: ShopAnalytics): AnalyticsBriefing {
  const { kpis, lost, services, utilization, surveys } = analytics;
  const received = change(kpis.revenueCollectedCents);
  const lostCount = lost.cancelled + lost.noShow;
  const quietest = [...utilization.fullness].sort((a, b) => a.fullPct - b.fullPct)[0];
  const quietTime = quietest
    ? `${WEEKDAYS[quietest.weekday]} at ${hourName(quietest.hour)}`
    : "Quiet hours";
  const quietPct = Math.round(quietest?.fullPct ?? 0);
  const best = services
    .filter((s) => s.time?.centsPerHour)
    .sort((a, b) => b.time!.centsPerHour! - a.time!.centsPerHour!)[0];

  const drivers: InsightDriver[] = [
    {
      metric: "Money received",
      movement: `${dollars(kpis.revenueCollectedCents.current)}${received ? `, ${received.text}` : ""}.`,
      cause: `${kpis.appointments.current.toLocaleString("en-US")} appointments, at ${dollars(kpis.avgTicketCents.current)} each on average.`,
      tone: received && received.pct < 0 ? "negative" : "positive",
    },
    {
      metric: "Lost appointments",
      movement: `${lostCount} cancelled or missed, worth ${dollars(lost.cents)}.`,
      cause: `${lost.noShow} of them were no-shows, who gave no chance to fill the chair.`,
      tone: "negative",
    },
    {
      metric: "Open chairs",
      movement: `${Math.round(utilization.capacityUsedPct)}% of your open time was booked.`,
      cause: `${quietTime} is the quietest, only ${quietPct}% full.`,
      tone: "watch",
    },
  ];
  if (surveys.avgRating !== null) {
    drivers.push({
      metric: "Ratings",
      movement: `${surveys.avgRating.toFixed(1)} stars from ${surveys.responses} answers.`,
      cause: `${Math.round(surveys.completionRatePct)}% of clients who got a survey answered it.`,
      tone: "positive",
    });
  }

  return {
    headline: `You received ${dollars(kpis.revenueCollectedCents.current)}${received ? `, ${received.text}` : ""}. Your quietest hour is the easiest place to grow.`,
    drivers,
    actions: [
      {
        title: `Fill ${quietTime}`,
        detail: "Offer that hour first to overdue clients. You can text them from this page.",
        impact: "high",
        evidence: `It was ${quietPct}% full.`,
      },
      {
        title: "Ask for a deposit on more bookings",
        detail: "Clients who have paid something are more likely to come or to cancel in time.",
        impact: "medium",
        evidence: `No-shows and cancellations were worth ${dollars(lost.cents)}.`,
      },
      ...(best
        ? [
            {
              title: `Suggest a ${best.name.toLowerCase()} more often`,
              detail: "It brings in the most for the time it takes.",
              impact: "low" as const,
              evidence: `${dollars(best.time!.centsPerHour!)} for each hour booked.`,
            },
          ]
        : []),
    ],
    risks: [],
  };
}
