import { EmptyState, Panel } from "@/components/analytics/shared";
import {
  emptiestHour,
  hourName,
  hourOfWeek,
  hoursSentence,
  weekdayName,
} from "@/lib/analytics-sentences";
import type { HourFullness, Utilization } from "@/lib/analytics-types";

/** At most this much of the bar color, so the figure on it can be read in light and dark. */
const DARKEST_PCT = 60;
const MINUTES_PER_HOUR = 60;

const inHours = (minutes: number) => `${Math.round(minutes / MINUTES_PER_HOUR)}h`;

export function HoursChart(props: { utilization: Utilization; keptAppointments: number }) {
  const { fullness, bookedMinutes, openMinutes, outsideMinutes } = props.utilization;
  return (
    <Panel
      id="hours"
      title="How full each hour is"
      says={hoursSentence(fullness, props.keptAppointments)}
      subtitle="Percent of the open time that was booked, on the shop's clock."
    >
      {fullness.length === 0 ? (
        <EmptyState message="No opening hours on these dates." />
      ) : (
        <HoursTable fullness={fullness} emptiest={emptiestHour(fullness, props.keptAppointments)} />
      )}
      <p className="text-label-sm text-on-surface-variant">
        {inHours(bookedMinutes)} booked of ~{inHours(openMinutes)} open: your opening hours for each
        provider who is active today. Time off and past team changes aren't counted.
        {outsideMinutes > 0 &&
          ` ${Math.round((outsideMinutes / MINUTES_PER_HOUR) * 10) / 10}h were booked outside your opening hours, so no hour above has them.`}
      </p>
    </Panel>
  );
}

function HoursTable(props: { fullness: HourFullness[]; emptiest: HourFullness | null }) {
  const { fullness, emptiest } = props;
  const weekdays = [...new Set(fullness.map((cell) => cell.weekday))];
  const first = Math.min(...fullness.map((cell) => cell.hour));
  const last = Math.max(...fullness.map((cell) => cell.hour));
  const hours = Array.from({ length: last - first + 1 }, (_, i) => first + i);
  const fullest = Math.max(...fullness.map((cell) => cell.fullPct), 1);
  return (
    <div className="overflow-x-auto">
      <table
        className="w-full table-fixed border-separate border-spacing-0.5 sm:border-spacing-1 text-label-sm tabular-nums"
        style={{ minWidth: 34 + hours.length * 26 }}
      >
        <thead>
          <tr className="text-on-surface-variant">
            <th className="w-8">
              <span className="sr-only">Weekday</span>
            </th>
            {hours.map((hour) => (
              <th key={hour} scope="col" className="py-1 font-medium">
                <span aria-hidden="true">{hourName(hour).replace(/ (.)m/, "$1")}</span>
                <span className="sr-only">{hourName(hour)}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weekdays.map((weekday) => (
            <tr key={weekday}>
              <th scope="row" className="text-left font-medium text-on-surface-variant">
                <span aria-hidden="true">{weekdayName(weekday).slice(0, 3)}</span>
                <span className="sr-only">{weekdayName(weekday)}</span>
              </th>
              {hours.map((hour) => {
                const cell = fullness.find((c) => c.weekday === weekday && c.hour === hour);
                return cell ? (
                  <HourCell
                    key={hour}
                    cell={cell}
                    share={cell.fullPct / fullest}
                    outlined={cell === emptiest}
                  />
                ) : (
                  <td key={hour} title={`${hourOfWeek({ weekday, hour })}: closed`} />
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function HourCell(props: { cell: HourFullness; share: number; outlined: boolean }) {
  const { cell, share, outlined } = props;
  const shown = Math.round(cell.fullPct);
  return (
    <td
      title={`${hourOfWeek(cell)}: ${shown}% full`}
      className={`h-9 rounded text-center text-on-surface ${outlined ? "outline-2 -outline-offset-2 outline-on-surface" : ""}`}
      style={{
        backgroundColor: `color-mix(in srgb, var(--color-chart-1) ${share * DARKEST_PCT}%, var(--color-surface-container))`,
      }}
    >
      {shown}
      <span className="hidden sm:inline">%</span>
    </td>
  );
}
