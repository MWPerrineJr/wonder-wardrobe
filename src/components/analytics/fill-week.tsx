import { money } from "@/components/analytics/shared";
import { OwnerLink } from "@/components/owner-link";
import { RecallButtons, UndoContact } from "@/components/recall-buttons";
import { CONTACTED_DAYS, contactedLabel, contactResultsText } from "@/lib/client-contacts";
import { LAPSED_DAYS } from "@/lib/clients";
import type { FillWeek as FillWeekData, Overdue, OverdueClient } from "@/lib/fill-week.functions";
import { dayName, hoursLabel, openText, type OpenHoursDay } from "@/lib/open-hours";

type Week = Extract<FillWeekData, { locked: false }>;
type Shop = { id: string; name: string; slug: string };

const CARD = "bg-surface border border-border-subtle rounded-xl p-5 shadow-sm flex flex-col gap-4";
const ROWS = "flex flex-col divide-y divide-border-subtle";
const ROW = "py-3 first:pt-0 flex items-center justify-between gap-3";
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
          <OwnerLink search={{ tab: "team", shop: shopId }} opens="your team" className={LINK}>
            Set up your team
          </OwnerLink>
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
          <span data-bar className="block h-full bg-primary" style={{ width: `${bookedPct}%` }} />
        </span>
      )}
    </li>
  );
}

function OverdueClients({ overdue, shop }: { overdue: Overdue; shop: Shop }) {
  const bookUrl = `${window.location.origin}/shop/${shop.slug}`;
  return (
    <section id="overdue" aria-label="Overdue clients" className={CARD}>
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
          {overdue.first.length === 0 ? (
            <p className="text-on-surface-variant">Nobody else to contact right now.</p>
          ) : (
            <ul aria-label="Clients to contact" className={ROWS}>
              {overdue.first.map((client) => (
                <OverdueRow key={client.key} client={client} shop={shop} bookUrl={bookUrl} />
              ))}
            </ul>
          )}
          <OwnerLink
            search={{ tab: "clients", shop: shop.id }}
            opens="your clients"
            className={LINK}
          >
            See all in Clients ({overdue.count})
          </OwnerLink>
        </>
      )}
      {overdue.contacted.count > 0 && <Contacted overdue={overdue} shopId={shop.id} />}
      {overdue.results.clients > 0 && (
        <p className="text-on-surface-variant border-t border-border-subtle pt-4">
          {contactResultsText(overdue.results, money(overdue.results.worthCents))}
        </p>
      )}
    </section>
  );
}

function Contacted({ overdue, shopId }: { overdue: Overdue; shopId: string }) {
  const { count, latest } = overdue.contacted;
  const title = `Contacted in the last ${CONTACTED_DAYS} days (${count})`;
  return (
    <div className="flex flex-col gap-3 border-t border-border-subtle pt-4">
      <h3 className="text-on-surface font-semibold">{title}</h3>
      <ul aria-label={title} className={ROWS}>
        {latest.map((client) => (
          <li key={client.key} className={ROW}>
            <div className="min-w-0">
              <p className="text-on-surface break-words">{client.name}</p>
              <p className="text-label-sm text-on-surface-variant">
                {contactedLabel(client.contactedOn, overdue.today)}
              </p>
            </div>
            <UndoContact shopId={shopId} contactId={client.contactId} name={client.name} />
          </li>
        ))}
      </ul>
      {count > latest.length && (
        <p className="text-label-sm text-text-muted">
          And {count - latest.length} more in Clients.
        </p>
      )}
    </div>
  );
}

function OverdueRow(props: { client: OverdueClient; shop: Shop; bookUrl: string }) {
  const { client, shop, bookUrl } = props;
  return (
    <li className={ROW}>
      <div className="min-w-0">
        <p className="text-on-surface font-semibold break-words">{client.name}</p>
        <p className="text-label-sm text-on-surface-variant">
          {client.daysSinceLastVisit} days ago · {client.visits}{" "}
          {client.visits === 1 ? "visit" : "visits"} · {money(client.spentCents)}
        </p>
      </div>
      <RecallButtons client={client} shopId={shop.id} shopName={shop.name} bookUrl={bookUrl} />
    </li>
  );
}
