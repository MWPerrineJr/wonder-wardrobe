import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";

import { AccountantDownload } from "@/components/accountant-download";
import { MonthPicker } from "@/components/month-picker";
import { useShopData } from "@/hooks/use-shop-data";
import type { MonthTotals as Totals } from "@/lib/month-totals";
import { signedMoney } from "@/lib/sale-labels";

/** What the shop made, a month at a time (R33). */
export function MonthTotals({ shopId, firstMonth }: { shopId: string; firstMonth?: string }) {
  const shopData = useShopData();
  const [chosenMonth, setChosenMonth] = useState(firstMonth);
  const query = useQuery({
    queryKey: ["month-totals", shopId, chosenMonth ?? "this-month"],
    queryFn: () => shopData.getMonthTotals({ data: { shopId, month: chosenMonth } }),
    placeholderData: keepPreviousData,
  });

  if (query.isPending) return <p className="text-on-surface-variant">Loading the month…</p>;
  if (query.isError) return <p className="text-error">{query.error.message}</p>;
  const { month, thisMonth, totals, missingSales } = query.data;

  return (
    <section
      data-testid="month-totals"
      className="bg-surface border border-border-subtle rounded-xl p-6 flex flex-col gap-4 shadow-sm"
    >
      <MonthPicker month={month} thisMonth={thisMonth} onChoose={setChosenMonth} />
      {missingSales > 0 && <MissingSales count={missingSales} />}
      <ProfitList totals={totals} />
      <p className="text-label-sm text-text-muted">
        Money counts on the day it was paid, so a deposit can be in an earlier month than its
        appointment. This is a record for you, not tax advice.
      </p>
      <div>
        <AccountantDownload shopId={shopId} />
      </div>
    </section>
  );
}

export function MissingSales({ count }: { count: number }) {
  return (
    <p className="border border-border-subtle rounded-lg p-4 text-on-surface">
      {count === 1
        ? "1 completed appointment was never checked out, so what the client paid at the shop isn't counted here."
        : `${count} completed appointments were never checked out, so what those clients paid at the shop isn't counted here.`}{" "}
      <Link to="/provider" className="text-primary underline">
        Open the schedule
      </Link>
    </p>
  );
}

function ProfitList({ totals }: { totals: Totals }) {
  const rows: [label: string, cents: number][] = [
    ["Money received", totals.receivedCents],
    ["Sales tax collected", -totals.taxCents],
    ["Tips", -totals.tipsCents],
    ["Processing fees", -totals.processingFeesCents],
    ["Expenses", -totals.expensesCents],
  ];
  return (
    <dl className="flex flex-col gap-2 text-on-surface-variant">
      {rows.map(([label, cents]) => (
        <div key={label} className="flex justify-between gap-4">
          <dt>{label}</dt>
          <dd data-figure className="text-on-surface">
            {signedMoney(cents)}
          </dd>
        </div>
      ))}
      <div className="flex justify-between gap-4 border-t border-border-subtle pt-3 font-headline-md text-headline-md font-bold text-on-surface">
        <dt>Profit</dt>
        <dd data-figure className={totals.profitCents < 0 ? "text-error" : "text-primary"}>
          {signedMoney(totals.profitCents)}
        </dd>
      </div>
      <div className="flex justify-between gap-4">
        <dt>Profit plus tips</dt>
        <dd className="text-on-surface">{signedMoney(totals.profitPlusTipsCents)}</dd>
      </div>
    </dl>
  );
}
