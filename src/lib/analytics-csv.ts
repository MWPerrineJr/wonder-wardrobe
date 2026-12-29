/** The file an owner downloads from the analytics page (spec R9): the figures the page shows. */
import { PRODUCTS_ROW_ID } from "./analytics-sales.ts";
import type { BookedTime, ProductRow, ProviderRow, ServiceRow } from "./analytics-types.ts";
import { toShopDate } from "./booking-time.ts";
import { csvText, dollars, safeText } from "./csv.ts";

export type CsvAnalytics = {
  range: { start: string; end: string };
  services: readonly Omit<ServiceRow, "sharePct">[];
  products: readonly ProductRow[];
  providers: readonly Omit<ProviderRow, "sharePct" | "avgRating">[];
};

type Row = {
  type: "Service" | "Product" | "Provider";
  name: string;
  count: number;
  salesCents: number;
  averageCents: number;
  time: BookedTime | null;
};

const HEADINGS = [
  "From",
  "To",
  "Type",
  "Name",
  "Sold or visits",
  "Sales",
  "Average",
  "Hours booked",
  "Sales per hour",
];

export function analyticsCsv(
  figures: CsvAnalytics,
  timeZone: string,
): { csv: string; count: number } {
  const { from, to } = shopDates(figures, timeZone);
  const rows = fileRows(figures);
  const csv = csvText([
    HEADINGS,
    ...rows.map((row) => [
      from,
      to,
      row.type,
      safeText(row.name),
      String(row.count),
      dollars(row.salesCents),
      dollars(row.averageCents),
      row.time ? (row.time.minutes / 60).toFixed(2) : "",
      row.time?.centsPerHour == null ? "" : dollars(row.time.centsPerHour),
    ]),
  ]);
  return { csv, count: rows.length };
}

export function analyticsFileName(figures: CsvAnalytics, timeZone: string): string {
  const { from, to } = shopDates(figures, timeZone);
  return `analytics-${from}-to-${to}.csv`;
}

/** The end is the first moment that isn't in the range, which can be midnight. */
function shopDates({ range }: CsvAnalytics, timeZone: string): { from: string; to: string } {
  return {
    from: toShopDate(range.start, timeZone),
    to: toShopDate(new Date(new Date(range.end).getTime() - 1), timeZone),
  };
}

function fileRows({ services, products, providers }: CsvAnalytics): Row[] {
  return [
    // Each product has its own row, so their total would count them twice.
    ...services
      .filter((service) => service.id !== PRODUCTS_ROW_ID)
      .map((service) => ({
        type: "Service" as const,
        name: service.name,
        count: service.bookings,
        salesCents: service.revenueCents,
        averageCents: service.avgPriceCents,
        time: service.time,
      })),
    ...products.map((product) => ({
      type: "Product" as const,
      name: product.name,
      count: product.sold,
      salesCents: product.cents,
      averageCents: product.avgCents,
      time: null,
    })),
    ...providers.map((provider) => ({
      type: "Provider" as const,
      name: provider.name,
      count: provider.appointments,
      salesCents: provider.revenueCents,
      averageCents: provider.avgTicketCents,
      time: provider.time,
    })),
  ];
}
