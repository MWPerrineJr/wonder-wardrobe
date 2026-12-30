import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import type { Retention, SurveyStats, Utilization } from "@/lib/analytics-types";
import {
  AXIS,
  CHART_COLORS,
  ChartTooltip,
  countAxis,
  EmptyState,
  hourLabel,
  money,
  Panel,
  pct,
  WEEKDAYS,
} from "@/components/analytics/shared";

const SENTIMENT_LABELS: Record<string, string> = {
  very_positive: "Very positive",
  positive: "Positive",
  neutral: "Neutral",
  negative: "Negative",
  very_negative: "Very negative",
};

export function SurveyPanel({ surveys }: { surveys: SurveyStats }) {
  const ratingData = surveys.ratingCounts.map((r) => ({ ...r, label: `${r.rating}★` }));
  return (
    <Panel
      title="Surveys & ratings"
      subtitle={`${surveys.responses} of ${surveys.invitesSent} invites completed (${pct(surveys.completionRatePct, 0)})`}
    >
      {surveys.responses === 0 ? (
        <EmptyState message="No survey responses yet in this period." />
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={ratingData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="var(--color-outline-variant)" vertical={false} />
                <XAxis dataKey="label" axisLine={AXIS} tickLine={false} tick={AXIS.tick} />
                <YAxis
                  allowDecimals={false}
                  tickFormatter={countAxis}
                  axisLine={false}
                  tickLine={false}
                  tick={AXIS.tick}
                  width={30}
                />
                <Tooltip content={<ChartTooltip />} />
                <Bar name="Responses" dataKey="count" radius={[4, 4, 0, 0]}>
                  {ratingData.map((row) => (
                    <Cell
                      key={row.rating}
                      fill={
                        row.rating >= 4
                          ? "var(--color-positive)"
                          : row.rating === 3
                            ? "var(--color-caution)"
                            : "var(--color-negative)"
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="flex flex-col gap-3">
            <div className="rounded-lg bg-surface-container p-4">
              <p className="text-label-sm text-on-surface-variant uppercase tracking-wide">
                Average rating
              </p>
              <p className="font-headline-md text-headline-md text-on-surface">
                {surveys.avgRating === null ? "—" : `${surveys.avgRating.toFixed(2)} / 5`}
              </p>
            </div>
            <ul className="flex flex-col gap-2">
              {surveys.sentiment.map((s, i) => (
                <li key={s.label} className="flex items-center gap-2 text-label-sm">
                  <span
                    className="w-2.5 h-2.5 shrink-0 rounded-sm"
                    style={{ backgroundColor: CHART_COLORS[i % CHART_COLORS.length] }}
                  />
                  <span className="text-on-surface-variant">
                    {SENTIMENT_LABELS[s.label] ?? s.label}
                  </span>
                  <span className="ml-auto text-on-surface font-semibold">{s.count}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </Panel>
  );
}

export function UtilizationHeatmap({ utilization }: { utilization: Utilization }) {
  const hours = [...new Set(utilization.cells.map((c) => c.hour))].sort((a, b) => a - b);
  const max = Math.max(...utilization.cells.map((c) => c.count), 1);
  const busiest = utilization.busiest;

  return (
    <Panel
      title="Capacity & peak hours"
      subtitle={
        busiest
          ? `Busiest slot: ${WEEKDAYS[busiest.weekday]} at ${hourLabel(busiest.hour)} — ${pct(utilization.capacityUsedPct, 0)} of open hours booked`
          : "No booked hours yet in this period."
      }
    >
      {utilization.cells.length === 0 ? (
        <EmptyState message="Set your opening hours to see utilization." />
      ) : (
        <>
          <div className="overflow-x-auto">
            <div className="min-w-[420px]">
              <div
                className="grid gap-1"
                style={{ gridTemplateColumns: `44px repeat(${hours.length}, minmax(0, 1fr))` }}
              >
                <span />
                {hours.map((h) => (
                  <span key={h} className="text-label-sm text-on-surface-variant text-center">
                    {hourLabel(h)}
                  </span>
                ))}
                {WEEKDAYS.map((day, weekday) => (
                  <div key={day} className="contents">
                    <span className="text-label-sm text-on-surface-variant self-center">{day}</span>
                    {hours.map((hour) => {
                      const cell = utilization.cells.find(
                        (c) => c.weekday === weekday && c.hour === hour,
                      );
                      const count = cell?.count ?? 0;
                      const open = cell?.open ?? false;
                      return (
                        <div
                          key={`${weekday}-${hour}`}
                          title={`${day} ${hourLabel(hour)} — ${count} appointment${count === 1 ? "" : "s"}${open ? "" : " (closed)"}`}
                          className="h-7 rounded"
                          style={{
                            backgroundColor:
                              count === 0
                                ? open
                                  ? "var(--color-surface-container)"
                                  : "var(--color-surface-dim)"
                                : CHART_COLORS[0],
                            opacity: count === 0 ? (open ? 1 : 0.45) : 0.25 + (count / max) * 0.75,
                          }}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>
          <p className="text-label-sm text-on-surface-variant mt-3">
            {Math.round(utilization.bookedMinutes / 60)}h booked of ~
            {Math.round(utilization.openMinutes / 60)}h open: your opening hours for each provider
            who is active today. Time off and past team changes aren't counted.
          </p>
        </>
      )}
    </Panel>
  );
}

export function RetentionPanel({ retention }: { retention: Retention }) {
  const data = [
    { name: "Returning", value: retention.returningCustomers },
    { name: "New", value: retention.newCustomers },
  ].filter((d) => d.value > 0);

  return (
    <Panel
      title="New vs returning"
      subtitle={`${pct(retention.returningSharePct, 0)} of customers in this period had visited before.`}
    >
      {data.length === 0 ? (
        <EmptyState message="No customers in this period yet." />
      ) : (
        <div className="grid gap-5 md:grid-cols-[200px_1fr] items-center">
          <div className="h-44">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data}
                  dataKey="value"
                  nameKey="name"
                  innerRadius="55%"
                  outerRadius="85%"
                  paddingAngle={2}
                  stroke="var(--color-surface)"
                >
                  {data.map((row, i) => (
                    <Cell key={row.name} fill={CHART_COLORS[i]} />
                  ))}
                </Pie>
                <Tooltip content={<ChartTooltip />} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div>
            <p className="text-label-sm text-on-surface-variant uppercase tracking-wide mb-2">
              Top repeat customers
            </p>
            {retention.topRepeat.length === 0 ? (
              <p className="text-label-sm text-on-surface-variant">No repeat visits yet.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {retention.topRepeat.map((c, i) => (
                  <li key={`${c.name}-${i}`} className="flex items-center gap-2 text-label-sm">
                    <span className="text-on-surface">{c.name}</span>
                    <span className="text-on-surface-variant">· {c.visits} visits</span>
                    <span className="ml-auto text-on-surface font-semibold">
                      {money(c.revenueCents)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </Panel>
  );
}
