import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";

import { MissingSales } from "@/components/month-totals";
import { getMonthTotals } from "@/lib/month-totals.functions";
import { monthName } from "@/lib/months";
import { signedMoney } from "@/lib/sale-labels";

/** This month's money, from the same function as Sales → By month (R33). */
export function MonthLine({ shopId }: { shopId: string }) {
  const query = useQuery({
    queryKey: ["month-totals", shopId, "this-month"],
    queryFn: () => getMonthTotals({ data: { shopId } }),
  });
  if (query.isPending) return <p className="text-on-surface-variant">Loading the month…</p>;
  if (query.isError) {
    return (
      <p className="text-on-surface-variant">This month couldn't load: {query.error.message}</p>
    );
  }
  const { month, totals, missingSales } = query.data;
  const title = `${monthName(month)} so far`;
  return (
    <section
      aria-label={title}
      className="bg-surface border border-border-subtle rounded-xl p-5 shadow-sm flex flex-col gap-4"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-2">
          <h2 className="text-label-md text-on-surface-variant">{title}</h2>
          <dl className="flex flex-wrap gap-x-8 gap-y-2">
            <Figure label="Received" cents={totals.receivedCents} />
            <Figure label="Profit" cents={totals.profitCents} />
          </dl>
        </div>
        <Link
          to="/owner"
          search={{ tab: "sales", view: "month", shop: shopId }}
          className="text-label-md text-primary underline"
        >
          See the month
        </Link>
      </div>
      {missingSales > 0 && <MissingSales count={missingSales} />}
    </section>
  );
}

function Figure({ label, cents }: { label: string; cents: number }) {
  return (
    <div className="flex items-baseline gap-2">
      <dt className="text-on-surface-variant">{label}</dt>
      <dd
        className={`font-headline-md text-headline-md ${cents < 0 ? "text-error" : "text-on-surface"}`}
      >
        {signedMoney(cents)}
      </dd>
    </div>
  );
}
