import { Fragment, useState, type ReactNode } from "react";

import { CHART_COLORS, EmptyState, money, Panel } from "@/components/analytics/shared";
import { salesSentence } from "@/lib/analytics-sentences";
import { PRODUCTS_ROW_ID } from "@/lib/analytics-sales";
import { NAME_COLUMN, nextSort, sortRows, type Direction, type Sort } from "@/lib/analytics-sort";
import type { BookedTime, ProductRow, ProviderRow, ServiceRow } from "@/lib/analytics-types";

const TIME_NOTE =
  "Per hour is what appointments in this period brought in for services, divided by the time booked for them. Extras count for the appointment's own service and provider. Sales without an appointment aren't in it.";

type Row = { id: string; name: string; revenueCents: number };

type Column<R> = {
  label: string;
  value: (row: R) => number | null;
  show: (value: number) => string;
  /** The rest only fit when a phone is held sideways. */
  onPhone?: boolean;
};

const perHour = (row: { time: BookedTime | null }) => row.time?.centsPerHour ?? null;
/** Hours with one decimal. */
const hours = (row: { time: BookedTime | null }) =>
  row.time && Math.round(row.time.minutes / 6) / 10;

const SALES = "Sales";
const FIRST_COLUMNS: Column<Row & { time: BookedTime | null }>[] = [
  { label: SALES, value: (row) => row.revenueCents, show: money, onPhone: true },
  { label: "Per hour", value: perHour, show: money, onPhone: true },
];
const HOURS = { label: "Hours", value: hours, show: String };

const SERVICE_COLUMNS: Column<ServiceRow>[] = [
  ...FIRST_COLUMNS,
  { label: "Sold", value: (row) => row.bookings, show: String },
  { label: "Avg price", value: (row) => row.avgPriceCents, show: money },
  HOURS,
];

const PROVIDER_COLUMNS: Column<ProviderRow>[] = [
  ...FIRST_COLUMNS,
  { label: "Visits", value: (row) => row.appointments, show: String },
  { label: "Avg ticket", value: (row) => row.avgTicketCents, show: money },
  { label: "Rating", value: (row) => row.avgRating, show: (rating) => `${rating.toFixed(1)}★` },
  HOURS,
];

export function ServicePerformance(props: { services: ServiceRow[]; products: ProductRow[] }) {
  const { services, products } = props;
  return (
    <Panel
      id="services"
      title="Sales by service"
      says={salesSentence(
        services.map((row) => ({
          id: row.id,
          name: row.name,
          sold: row.bookings,
          cents: row.revenueCents,
          centsPerHour: perHour(row),
        })),
      )}
      subtitle="What was charged at checkout, after discounts and refunds, before tax and tips. Appointments not checked out count at their listed price."
    >
      <SalesTable
        firstHeading="Service"
        rows={services}
        columns={SERVICE_COLUMNS}
        below={(row) => row.id === PRODUCTS_ROW_ID && <ProductRows products={products} />}
      />
    </Panel>
  );
}

export function ProviderPerformance({ providers }: { providers: ProviderRow[] }) {
  return (
    <Panel
      id="providers"
      title="Sales by provider"
      says={salesSentence(
        providers.map((row) => ({
          id: row.id,
          name: row.name,
          sold: row.appointments,
          cents: row.revenueCents,
          centsPerHour: perHour(row),
        })),
      )}
      subtitle="Services and products each person sold, counted the same way, with their average survey rating."
    >
      <SalesTable firstHeading="Provider" rows={providers} columns={PROVIDER_COLUMNS} />
    </Panel>
  );
}

const SIDEWAYS = "hidden sm:table-cell";

function SalesTable<R extends Row>(props: {
  firstHeading: string;
  rows: R[];
  columns: Column<R>[];
  below?: (row: R) => ReactNode;
}) {
  const { firstHeading, rows, columns, below } = props;
  const [sort, setSort] = useState<Sort>({ column: SALES, direction: "descending" });
  if (rows.length === 0) return <EmptyState message="No sales in this period." />;

  const sortedBy = columns.find((column) => column.label === sort.column);
  const sorted = sortRows(rows, sortedBy ? sortedBy.value : (row) => row.name, sort.direction);
  const highest = Math.max(...rows.map((row) => row.revenueCents), 1);
  const heading = (column: string) => ({
    direction: sort.column === column ? sort.direction : undefined,
    onSort: () => setSort(nextSort(sort, column)),
  });
  return (
    <>
      <table className="w-full text-label-sm">
        <thead>
          <tr>
            <Heading {...heading(NAME_COLUMN)} className="text-left w-2/5">
              {firstHeading}
            </Heading>
            {columns.map(({ label, onPhone }) => (
              <Heading
                key={label}
                {...heading(label)}
                className={`pl-3 text-right ${onPhone ? "" : SIDEWAYS}`}
              >
                {label}
              </Heading>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((row) => (
            <Fragment key={row.id}>
              <tr className="border-t border-border-subtle">
                <th scope="row" className="py-3 text-left font-medium text-on-surface break-words">
                  {row.name}
                  <SalesBar share={row.revenueCents / highest} />
                </th>
                {columns.map(({ label, value, show, onPhone }) => {
                  const figure = value(row);
                  return (
                    <td
                      key={label}
                      className={`py-3 pl-3 text-right tabular-nums whitespace-nowrap ${label === SALES ? "text-on-surface font-semibold" : "text-on-surface-variant"} ${onPhone ? "" : SIDEWAYS}`}
                    >
                      {figure === null ? "—" : show(figure)}
                    </td>
                  );
                })}
              </tr>
              {below?.(row)}
            </Fragment>
          ))}
        </tbody>
      </table>
      <p className="text-label-sm text-on-surface-variant">
        <span className="sm:hidden">Turn your phone sideways to see every column. </span>
        {TIME_NOTE}
      </p>
    </>
  );
}

function Heading(props: {
  direction: Direction | undefined;
  onSort: () => void;
  className: string;
  children: string;
}) {
  const { direction, onSort, className, children } = props;
  return (
    <th scope="col" aria-sort={direction} className={className}>
      <button
        type="button"
        onClick={onSort}
        className={`min-h-11 hover:text-on-surface ${direction ? "font-semibold text-on-surface" : "font-medium text-on-surface-variant"}`}
      >
        {children}
        {direction && <span aria-hidden="true">{direction === "descending" ? " ↓" : " ↑"}</span>}
      </button>
    </th>
  );
}

/** Refunds of older sales can put a row below zero, which has no bar. */
function SalesBar({ share }: { share: number }) {
  return (
    <span
      data-bar
      aria-hidden="true"
      className="mt-2 block h-2 rounded-sm"
      style={{ width: `${Math.max(share, 0) * 100}%`, backgroundColor: CHART_COLORS[0] }}
    />
  );
}

/** They stay under their line, however the table is sorted. */
function ProductRows({ products }: { products: ProductRow[] }) {
  return products.map((row) => (
    <tr key={row.id} className="text-on-surface-variant">
      <th scope="row" className="py-1.5 pl-4 text-left font-normal break-words">
        {row.name}
      </th>
      <td className="py-1.5 pl-3 text-right tabular-nums">{money(row.cents)}</td>
      <td className="py-1.5 pl-3 text-right">—</td>
      <td className={`py-1.5 pl-3 text-right ${SIDEWAYS}`}>{row.sold}</td>
      <td className={`py-1.5 pl-3 text-right tabular-nums ${SIDEWAYS}`}>{money(row.avgCents)}</td>
      <td className={`py-1.5 pl-3 text-right ${SIDEWAYS}`}>—</td>
    </tr>
  ));
}
