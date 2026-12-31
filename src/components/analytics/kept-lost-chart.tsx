import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import {
  AXIS,
  CHART_COLORS,
  ChartLegend,
  ChartTooltip,
  countAxis,
  EmptyState,
  Panel,
  X_LABELS,
} from "@/components/analytics/shared";
import { keptLostSentence } from "@/lib/analytics-sentences";
import type { LostAppointments, SeriesPoint } from "@/lib/analytics-types";

const COLORS = {
  kept: CHART_COLORS[1],
  pending: "var(--color-caution)",
  lost: "var(--color-negative)",
};

export function KeptLostChart({ series, lost }: { series: SeriesPoint[]; lost: LostAppointments }) {
  const total = series.reduce((sum, point) => sum + point.total, 0);
  const anyPending = series.some((point) => point.pending > 0);
  // Lost ones hang below the line, so they're below zero for the chart.
  const data = series.map((point) => ({
    label: point.label,
    kept: point.completed + point.confirmed,
    pending: point.pending,
    lost: -(point.cancelled + point.noShow),
  }));
  return (
    <Panel
      id="kept-lost"
      title="Kept and lost appointments"
      says={keptLostSentence({ total, lost })}
    >
      {total === 0 ? (
        <EmptyState message="No appointments booked in this period." />
      ) : (
        <>
          <ChartLegend
            items={[
              { name: "Kept", color: COLORS.kept },
              ...(anyPending ? [{ name: "Not confirmed", color: COLORS.pending }] : []),
              { name: "Cancelled or no-show", color: COLORS.lost },
            ]}
          />
          <div className="h-64" role="img" aria-label="Chart of kept and lost appointments">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data}
                stackOffset="sign"
                margin={{ top: 8, right: 8, left: 4, bottom: 0 }}
              >
                <CartesianGrid stroke="var(--color-outline-variant)" vertical={false} />
                <XAxis
                  dataKey="label"
                  {...X_LABELS}
                  axisLine={false}
                  tickLine={false}
                  tick={AXIS.tick}
                />
                <YAxis
                  allowDecimals={false}
                  tickFormatter={(count: number) => countAxis(Math.abs(count))}
                  axisLine={false}
                  tickLine={false}
                  tick={AXIS.tick}
                  width={36}
                />
                <Tooltip
                  cursor={{ fill: "var(--color-surface-container)" }}
                  content={<ChartTooltip format={(count) => String(Math.abs(count))} />}
                />
                <Bar
                  isAnimationActive={false}
                  stackId="s"
                  name="Kept"
                  dataKey="kept"
                  fill={COLORS.kept}
                />
                {anyPending && (
                  <Bar
                    isAnimationActive={false}
                    stackId="s"
                    name="Not confirmed"
                    dataKey="pending"
                    fill={COLORS.pending}
                  />
                )}
                <Bar
                  isAnimationActive={false}
                  className="below-the-line"
                  stackId="s"
                  name="Lost"
                  dataKey="lost"
                  fill={COLORS.lost}
                />
                <ReferenceLine y={0} stroke="var(--color-outline)" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
    </Panel>
  );
}
