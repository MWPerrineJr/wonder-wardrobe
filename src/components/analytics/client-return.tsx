import { useQuery } from "@tanstack/react-query";

import { analyticsQuery } from "@/components/analytics/analytics-query";
import { money, Panel, pct } from "@/components/analytics/shared";
import type { AnalyticsPeriod } from "@/lib/analytics-range";
import { RETURN_DAYS } from "@/lib/analytics-return";
import { clientsSentence } from "@/lib/analytics-sentences";
import type { Retention, ReturnMonth } from "@/lib/analytics-types";
import { getClientReturn } from "@/lib/client-return.functions";
import { monthName } from "@/lib/months";
import { getStripeEnvironment } from "@/lib/stripe";

/**
 * New and returning clients in the chosen dates, and by month who came back. Those are always the
 * last 12 months: in a short or recent period nobody has had time to come back.
 */
export function ClientReturn({ shopId, period }: { shopId: string; period: AnalyticsPeriod }) {
  const query = useQuery({
    queryKey: ["owner", "analytics", "client-return", shopId],
    queryFn: () => getClientReturn({ data: { shopId, environment: getStripeEnvironment() } }),
  });
  // When these fail, "Your numbers" already says so.
  const { data: numbers } = useQuery(analyticsQuery(shopId, period));
  // Without a plan, the upgrade panel says so.
  if (query.data?.locked || numbers?.locked) return null;
  const months = query.data?.months ?? null;
  const says = clientsSentence({
    mix: numbers?.retention ?? null,
    days: numbers?.range.days ?? 0,
    months,
  });
  return (
    <Panel title="Do new clients come back?" says={says}>
      <div className="grid gap-x-12 gap-y-6 lg:grid-cols-2">
        <div className="flex flex-col gap-2">
          <h3 className="text-on-surface font-semibold">The last 12 months</h3>
          {query.isPending && <p className="text-on-surface-variant">Loading your new clients…</p>}
          {query.isError && (
            <p className="text-on-surface-variant">
              Your new clients couldn't load: {query.error.message}
            </p>
          )}
          {months && <MonthsTable months={months} />}
        </div>
        {numbers && <CameMost clients={numbers.retention.topRepeat} />}
      </div>
      <p className="text-label-sm text-on-surface-variant">
        Back means a visit on a later day, within {RETURN_DAYS} days of the first. Someone is new at
        their first visit in the app, so the regulars of a shop that just joined count as new at
        first. Deleted accounts aren't counted.
      </p>
    </Panel>
  );
}

function MonthsTable({ months }: { months: ReturnMonth[] }) {
  if (months.length === 0) {
    return <p className="text-on-surface-variant">No new clients in the last 12 months.</p>;
  }
  return (
    <table className="w-full text-label-sm">
      <thead>
        <tr className="text-on-surface-variant text-left">
          <th className="py-2 font-medium">First visit</th>
          <th className="py-2 pl-3 font-medium text-right">New clients</th>
          <th className="py-2 pl-3 font-medium text-right">Back within {RETURN_DAYS} days</th>
        </tr>
      </thead>
      <tbody>
        {months.map((row) => (
          <tr key={row.month} className="border-t border-border-subtle">
            <td className="py-2 text-on-surface">{monthName(row.month)}</td>
            <td className="py-2 pl-3 text-right text-on-surface-variant">{row.newClients}</td>
            <td className="py-2 pl-3 text-right text-on-surface">{returnedText(row)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function CameMost({ clients }: { clients: Retention["topRepeat"] }) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-on-surface font-semibold">Who came most, in the dates chosen above</h3>
      {clients.length === 0 ? (
        <p className="text-on-surface-variant">Nobody came more than once.</p>
      ) : (
        <ul className="divide-y divide-border-subtle text-label-sm">
          {clients.map((client, i) => (
            <li key={`${client.name}-${i}`} className="flex items-center gap-2 py-2">
              <span className="min-w-0 break-words text-on-surface">{client.name}</span>
              <span className="shrink-0 text-on-surface-variant">{client.visits} visits</span>
              <span className="ml-auto text-on-surface font-semibold">
                {money(client.revenueCents)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function returnedText({ newClients, decided, returned }: ReturnMonth): string {
  if (decided === 0) return "Too early to tell";
  if (decided === newClients) return `${returned} (${pct((returned / decided) * 100)})`;
  return `${returned} of ${decided} so far, ${newClients - decided} too early to tell`;
}
