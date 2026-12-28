import { addMonths, monthName } from "@/lib/months";

const buttonClass =
  "bg-surface border border-border-subtle text-on-surface rounded-lg px-4 py-2 hover:border-primary transition-colors font-label-md disabled:opacity-50";

/** The month's name between two arrows. It stops at this month: nothing is dated later. */
export function MonthPicker({
  month,
  thisMonth,
  onChoose,
}: {
  month: string;
  thisMonth: string;
  /** Undefined is this month at the shop, which only the server knows for sure. */
  onChoose: (month: string | undefined) => void;
}) {
  const go = (next: string) => onChoose(next >= thisMonth ? undefined : next);
  return (
    <div className="flex items-center justify-between gap-3">
      <button
        type="button"
        aria-label="Previous month"
        onClick={() => go(addMonths(month, -1))}
        className={buttonClass}
      >
        ‹
      </button>
      <h2 className="font-headline-md text-headline-md text-on-surface text-center">
        {monthName(month)}
      </h2>
      <button
        type="button"
        aria-label="Next month"
        disabled={month >= thisMonth}
        onClick={() => go(addMonths(month, 1))}
        className={buttonClass}
      >
        ›
      </button>
    </div>
  );
}
