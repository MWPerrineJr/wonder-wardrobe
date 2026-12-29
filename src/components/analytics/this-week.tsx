import { useQuery } from "@tanstack/react-query";

import { FillWeek } from "@/components/analytics/fill-week";
import { MonthLine } from "@/components/analytics/month-line";
import { getFillWeek } from "@/lib/fill-week.functions";
import { getStripeEnvironment } from "@/lib/stripe";

/** What an owner can act on now. It loads apart from the charts, so one can fail without the other. */
export function ThisWeek({ shop }: { shop: { id: string; name: string; slug: string } }) {
  const query = useQuery({
    queryKey: ["owner", "analytics", "fill-week", shop.id],
    queryFn: () => getFillWeek({ data: { shopId: shop.id, environment: getStripeEnvironment() } }),
  });
  if (query.isPending) return <p className="text-on-surface-variant">Loading your week…</p>;
  // Without a plan, the upgrade panel below says so.
  if (query.data?.locked) return null;
  return (
    <>
      <MonthLine shopId={shop.id} />
      {query.data ? (
        <FillWeek week={query.data} shop={shop} />
      ) : (
        <p className="text-on-surface-variant">Your week couldn't load: {query.error?.message}</p>
      )}
    </>
  );
}
