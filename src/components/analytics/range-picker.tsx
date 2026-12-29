import { useState } from "react";

import { MAX_DAYS, type AnalyticsPeriod } from "@/lib/analytics-range";
import { ANALYTICS_RANGES } from "@/lib/analytics-types";
import { addDays } from "@/lib/booking-time";

const RANGE_LABELS: Record<number, string> = {
  7: "7 days",
  30: "30 days",
  90: "90 days",
  365: "12 months",
};
const DAYS_SUGGESTED = 30;

/** Dates are the shop's, so `today` is too. */
export function RangePicker({
  period,
  today,
  onChoose,
}: {
  period: AnalyticsPeriod;
  today: string;
  onChoose: (period: AnalyticsPeriod) => void;
}) {
  const [choosingDates, setChoosingDates] = useState(false);
  return (
    <div className="flex flex-col gap-3 md:items-end">
      <div className="flex rounded-lg border border-border-subtle bg-surface overflow-hidden">
        {ANALYTICS_RANGES.map((days) => (
          <RangeButton
            key={days}
            label={RANGE_LABELS[days]}
            pressed={!choosingDates && "days" in period && period.days === days}
            onClick={() => {
              setChoosingDates(false);
              onChoose({ days });
            }}
          />
        ))}
        <RangeButton
          label="Custom"
          pressed={choosingDates}
          onClick={() => setChoosingDates(true)}
        />
      </div>
      {choosingDates && <DatesForm today={today} onChoose={onChoose} />}
    </div>
  );
}

function RangeButton({
  label,
  pressed,
  onClick,
}: {
  label: string;
  pressed: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={`px-3 py-2 text-label-sm transition-colors ${
        pressed
          ? "bg-primary text-on-primary font-semibold"
          : "text-on-surface-variant hover:text-on-surface"
      }`}
    >
      {label}
    </button>
  );
}

function DatesForm({
  today,
  onChoose,
}: {
  today: string;
  onChoose: (dates: { from: string; to: string }) => void;
}) {
  const [from, setFrom] = useState(addDays(today, 1 - DAYS_SUGGESTED));
  const [to, setTo] = useState(today);
  return (
    <form
      className="flex flex-wrap items-end gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        onChoose({ from, to });
      }}
    >
      <DateField
        label="From"
        value={from}
        min={to ? addDays(to, 1 - MAX_DAYS) : undefined}
        max={to || today}
        onChange={setFrom}
      />
      <DateField label="To" value={to} max={today} onChange={setTo} />
      <button
        type="submit"
        className="bg-primary text-on-primary font-label-md text-label-md rounded-lg px-4 py-2 hover:bg-primary/90 transition-colors"
      >
        Show
      </button>
    </form>
  );
}

function DateField({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: string;
  min?: string;
  max: string;
  onChange: (date: string) => void;
}) {
  return (
    <label className="flex flex-col gap-1 text-label-sm text-on-surface-variant">
      {label}
      <input
        type="date"
        required
        value={value}
        min={min}
        max={max}
        onChange={(e) => onChange(e.target.value)}
        className="bg-surface border border-border-subtle rounded-lg px-3 py-2 text-on-surface"
      />
    </label>
  );
}
