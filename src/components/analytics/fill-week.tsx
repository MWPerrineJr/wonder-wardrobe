import { Link } from "@tanstack/react-router";

import { money } from "@/components/analytics/shared";
import { RecallButtons } from "@/components/recall-buttons";
import { LAPSED_DAYS } from "@/lib/clients";
import type { FillWeek as FillWeekData, OverdueClient } from "@/lib/fill-week.functions";
import { dayName, hoursLabel, openText, type OpenHoursDay } from "@/lib/open-hours";

type Week = Extract<FillWeekData, { locked: false }>;
type Shop = { id: string; name: string; slug: string };

const CARD = "bg-surface border border-border-subtle rounded-xl p-5 shadow-sm flex flex-col gap-4";
const LINK = "text-label-md text-primary underline self-start";

const sumOf = (days: readonly OpenHoursDay[], field: "freeMinutes" | "totalMinutes"): number =>
  days.reduce((total, day) => total + day[field], 0);

export function FillWeek({ week, shop }: { week: Week; shop: Shop }) {
  return (
    <div className="grid grid-cols-1 gap-gutter lg:grid-cols-2">
      <OpenHours days={week.days} activeProviders={week.activeProviders} shopId={shop.id} />
      <OverdueClients overdue={week.overdue} shop={shop} />
    </div>
  );
}

function OpenHours(props: { days: OpenHoursDay[]; activeProviders: number; shopId: string }) {
  const { days, activeProviders, shopId } = props;
  return (
    <section aria-label="Fill the week" className={CARD}>
      <div>
        <h2 className="font-headline-md text-headline-md text-on-surface">Fill the week</h2>
        {activeProviders > 0 && (
          <p className="text-on-surface-variant mt-1">
            {hoursLabel(sumOf(days, "freeMinutes"))} of {hoursLabel(sumOf(days, "totalMinutes"))}{" "}
            are still open in the next 7 days.
          </p>
        )}
      </div>
      {activeProviders === 0 ? (
        <>
          <p className="text-on-surface-variant">
            Nobody on your team is taking bookings, so there are no open hours.
          </p>
          <Link to="/owner" search={{ tab: "team", shop: shopId }} className={LINK}>
            Set up your team
          </Link>
        </>
      ) : (
        <>
          <ul className="flex flex-col gap-3">
            {days.map((day, i) => (
              <DayRow key={day.date} day={day} name={i === 0 ? "Today" : dayName(day.date)} />
            ))}
          </ul>
          <p className="text-label-sm text-text-muted">
            Your opening hours for each active provider, less what's booked. Time blocked in Google
            Calendar isn't taken off.
          </p>
        </>
      )}
    </section>
  );
}

function DayRow({ day, name }: { day: OpenHoursDay; name: string }) {
  const { freeMinutes, totalMinutes } = day;
  const bookedPct = totalMinutes === 0 ? 0 : (1 - freeMinutes / totalMinutes) * 100;
  return (
    <li className="grid grid-cols-[4.5rem_1fr] gap-x-3 gap-y-1 text-body-md">
      <span className="text-on-surface font-semibold">{name}</span>
      <span className="text-on-surface-variant text-right">{openText(day)}</span>
      {totalMinutes > 0 && (
        <span
          aria-hidden
          className="col-span-2 h-2 rounded-full bg-surface-container overflow-hidden"
        >
          <span className="block h-full bg-primary" style={{ width: `${bookedPct}%` }} />
        </span>
      )}
    </li>
  );
}

function OverdueClients({ overdue, shop }: { overdue: Week["overdue"]; shop: Shop }) {
  const bookUrl = `${window.location.origin}/shop/${shop.slug}`;
  return (
    <section aria-label="Overdue clients" className={CARD}>
      <div>
        <h2 className="font-headline-md text-headline-md text-on-surface">Overdue clients</h2>
        <p className="text-on-surface-variant mt-1">
          No visit in {LAPSED_DAYS} days or more, and nothing booked. Highest spending first.
        </p>
      </div>
      {overdue.count === 0 ? (
        <p className="text-on-surface-variant">Nobody is overdue.</p>
      ) : (
        <>
          <ul className="flex flex-col divide-y divide-border-subtle">
            {overdue.first.map((client) => (
              <OverdueRow key={client.key} client={client} shopName={shop.name} bookUrl={bookUrl} />
            ))}
          </ul>
          <Link to="/owner" search={{ tab: "clients", shop: shop.id }} className={LINK}>
            See all in Clients ({overdue.count})
          </Link>
        </>
      )}
    </section>
  );
}

function OverdueRow(props: { client: OverdueClient; shopName: string; bookUrl: string }) {
  const { client, shopName, bookUrl } = props;
  return (
    <li className="py-3 first:pt-0 flex items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="text-on-surface font-semibold break-words">{client.name}</p>
        <p className="text-label-sm text-on-surface-variant">
          {client.daysSinceLastVisit} days ago · {client.visits}{" "}
          {client.visits === 1 ? "visit" : "visits"} · {money(client.spentCents)}
        </p>
      </div>
      <RecallButtons client={client} shopName={shopName} bookUrl={bookUrl} />
    </li>
  );
}
