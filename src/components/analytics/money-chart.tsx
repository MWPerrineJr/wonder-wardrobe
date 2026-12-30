import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import {
  AXIS,
  CHART_COLORS,
  ChartTooltip,
  EmptyState,
  money,
  moneyAxis,
  Panel,
  X_LABELS,
} from "@/components/analytics/shared";
import { bestPoint, moneySentence, periodBefore } from "@/lib/analytics-sentences";
import type { SeriesPoint, ShopAnalytics, TrendValue } from "@/lib/analytics-types";

export function MoneyChart({
  series,
  range: { days, granularity },
  received,
}: {
  series: SeriesPoint[];
  range: ShopAnalytics["range"];
  received: TrendValue;
}) {
  const hasBars = series.some((point) => point.revenueCollectedCents !== 0);
  const before = periodBefore(days);
  return (
    <Panel
      id="money"
      title="Money received"
      says={moneySentence({ received, days, granularity, series })}
      subtitle="Online and at checkout, with tax and tips."
    >
      {hasBars ? <Bars series={series} /> : <EmptyState message="No money in this period yet." />}
      {(received.current > 0 || received.previous > 0) && (
        <div className="flex flex-col gap-3 text-label-md font-normal tracking-normal">
          <TotalBar
            label={days === 1 ? "This day" : `These ${days} days`}
            cents={received.current}
            highest={Math.max(received.current, received.previous)}
            color={CHART_COLORS[0]}
          />
          <TotalBar
            label={`${before[0]!.toUpperCase()}${before.slice(1)}`}
            cents={received.previous}
            highest={Math.max(received.current, received.previous)}
            color="var(--color-outline)"
          />
        </div>
      )}
    </Panel>
  );
}

function Bars({ series }: { series: SeriesPoint[] }) {
  const best = bestPoint(series);
  const data = series.map((point) => ({
    ...point,
    bestLabel: point === best ? money(point.revenueCollectedCents) : "",
  }));
  return (
    <div className="h-64" role="img" aria-label="Chart of the money received over time">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 20, right: 8, left: 4, bottom: 0 }}>
          <CartesianGrid stroke="var(--color-outline-variant)" vertical={false} />
          <XAxis dataKey="label" {...X_LABELS} axisLine={AXIS} tickLine={false} tick={AXIS.tick} />
          <YAxis
            tickFormatter={moneyAxis}
            axisLine={false}
            tickLine={false}
            tick={AXIS.tick}
            width={56}
          />
          <Tooltip
            cursor={{ fill: "var(--color-surface-container)" }}
            content={<ChartTooltip format={(cents) => money(cents)} />}
          />
          <Bar
            isAnimationActive={false}
            name="Received"
            dataKey="revenueCollectedCents"
            fill={CHART_COLORS[0]}
            radius={[2, 2, 0, 0]}
          >
            <LabelList
              dataKey="bestLabel"
              position="top"
              fill="var(--color-on-surface)"
              fontSize={12}
              fontWeight={600}
            />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function TotalBar(props: { label: string; cents: number; highest: number; color: string }) {
  const { label, cents, highest, color } = props;
  return (
    <div className="grid grid-cols-[1fr_auto] gap-y-1.5">
      <span className="text-on-surface-variant">{label}</span>
      <span data-figure className="text-on-surface font-semibold">
        {money(cents)}
      </span>
      <div
        data-bar
        className="col-span-2 h-3 rounded-sm"
        style={{ width: `${(Math.max(cents, 0) / highest) * 100}%`, backgroundColor: color }}
      />
    </div>
  );
}
