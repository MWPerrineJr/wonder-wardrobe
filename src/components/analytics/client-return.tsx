import { useQuery } from "@tanstack/react-query";

import { EmptyState, Panel, pct } from "@/components/analytics/shared";
import { RETURN_DAYS } from "@/lib/analytics-return";
import type { ReturnMonth } from "@/lib/analytics-types";
import { getClientReturn } from "@/lib/client-return.functions";
import { monthName } from "@/lib/months";
import { getStripeEnvironment } from "@/lib/stripe";

/** Always the last 12 months: in a short or recent period nobody has had time to come back. */
export function ClientReturn({ shopId }: { shopId: string }) {
  const query = useQuery({
    queryKey: ["owner", "analytics", "client-return", shopId],
    queryFn: () => getClientReturn({ data: { shopId, environment: getStripeEnvironment() } }),
  });
  if (query.isPending) {
    return <p className="text-on-surface-variant">Loading your new clients…</p>;
  }
  if (query.isError) {
    return (
      <p className="text-on-surface-variant">
        Your new clients couldn't load: {query.error.message}
      </p>
    );
  }
  // Without a plan, the upgrade panel says so.
  if (query.data.locked) return null;
  const { months } = query.data;
  return (
    <Panel
      title="Do new clients come back?"
      subtitle={`The last 12 months, whatever dates are chosen above. Back means a visit on a later day, within ${RETURN_DAYS} days of the first.`}
    >
      {months.length === 0 ? (
        <EmptyState message="No new clients in the last 12 months." />
      ) : (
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
      )}
      <p className="text-label-sm text-on-surface-variant">
        Someone is new at their first visit in the app, so the regulars of a shop that just joined
        count as new at first. Deleted accounts aren't counted.
      </p>
    </Panel>
  );
}

function returnedText({ newClients, decided, returned }: ReturnMonth): string {
  if (decided === 0) return "Too early to tell";
  if (decided === newClients) return `${returned} (${pct((returned / decided) * 100)})`;
  return `${returned} of ${decided} so far, ${newClients - decided} too early to tell`;
}
