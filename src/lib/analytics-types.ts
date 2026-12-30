// Client-safe DTO shapes for the owner analytics dashboard.

export type Granularity = "day" | "week" | "month";

export type TrendValue = { current: number; previous: number };

export type AnalyticsKpis = {
  revenueBookedCents: TrendValue;
  revenueCollectedCents: TrendValue;
  appointments: TrendValue;
  avgTicketCents: TrendValue;
  completionRate: TrendValue;
  avgRating: TrendValue;
};

export type SeriesPoint = {
  bucket: string;
  label: string;
  revenueBookedCents: number;
  revenueCollectedCents: number;
  total: number;
  completed: number;
  confirmed: number;
  pending: number;
  cancelled: number;
  noShow: number;
  lostRatePct: number;
  returningSharePct: number | null;
};

/** Time booked in the calendar, not the time an appointment really took. */
export type BookedTime = { minutes: number; centsPerHour: number | null };

export type ProductRow = {
  id: string;
  name: string;
  sold: number;
  cents: number;
  avgCents: number;
};

export type ServiceRow = {
  id: string;
  name: string;
  bookings: number;
  revenueCents: number;
  avgPriceCents: number;
  sharePct: number;
  /** Null for products, and when the range has none of its appointments. */
  time: BookedTime | null;
};

export type ProviderRow = {
  id: string;
  name: string;
  appointments: number;
  revenueCents: number;
  avgTicketCents: number;
  avgRating: number | null;
  sharePct: number;
  time: BookedTime | null;
};

export type SurveyStats = {
  invitesSent: number;
  responses: number;
  completionRatePct: number;
  avgRating: number | null;
  ratingCounts: { rating: number; count: number }[];
  sentiment: { label: string; count: number }[];
};

export type HeatmapCell = { weekday: number; hour: number; count: number; open: boolean };

/** Only hours the shop is open. 0 is Sunday. */
export type HourFullness = { weekday: number; hour: number; fullPct: number };

export type Utilization = {
  cells: HeatmapCell[];
  fullness: HourFullness[];
  /** Booked outside opening hours: in `bookedMinutes`, but in no hour of `fullness`. */
  outsideMinutes: number;
  openHours: { weekday: number; openHour: number; closeHour: number; closed: boolean }[];
  bookedMinutes: number;
  openMinutes: number;
  capacityUsedPct: number;
  busiest: { weekday: number; hour: number; count: number } | null;
};

export type Retention = {
  newCustomers: number;
  returningCustomers: number;
  returningSharePct: number;
  /** Clients with more than one visit in the range. The list below holds only the top few. */
  repeatCustomers: number;
  topRepeat: { name: string; visits: number; revenueCents: number }[];
};

/** Cancelled appointments and no-shows, at list prices. */
export type LostAppointments = { cancelled: number; noShow: number; cents: number };

export type ReturnMonth = {
  /** YYYY-MM, of the first visit. */
  month: string;
  newClients: number;
  /** Those whose time to come back is over. */
  decided: number;
  /** Out of the decided ones. */
  returned: number;
};

export type ShopAnalytics = {
  locked: boolean;
  range: { start: string; end: string; days: number; granularity: Granularity };
  kpis: AnalyticsKpis;
  series: SeriesPoint[];
  lost: LostAppointments;
  services: ServiceRow[];
  products: ProductRow[];
  providers: ProviderRow[];
  surveys: SurveyStats;
  utilization: Utilization;
  retention: Retention;
};

export const ANALYTICS_RANGES = [7, 30, 90, 365] as const;

export function granularityForDays(days: number): Granularity {
  if (days <= 90) return "day";
  if (days <= 180) return "week";
  return "month";
}

export function emptyAnalytics(days: number): ShopAnalytics {
  const zero: TrendValue = { current: 0, previous: 0 };
  const end = new Date();
  const start = new Date(end.getTime() - days * 86400000);
  return {
    locked: true,
    range: {
      start: start.toISOString(),
      end: end.toISOString(),
      days,
      granularity: granularityForDays(days),
    },
    kpis: {
      revenueBookedCents: zero,
      revenueCollectedCents: zero,
      appointments: zero,
      avgTicketCents: zero,
      completionRate: zero,
      avgRating: zero,
    },
    series: [],
    lost: { cancelled: 0, noShow: 0, cents: 0 },
    services: [],
    products: [],
    providers: [],
    surveys: {
      invitesSent: 0,
      responses: 0,
      completionRatePct: 0,
      avgRating: null,
      ratingCounts: [],
      sentiment: [],
    },
    utilization: {
      cells: [],
      fullness: [],
      outsideMinutes: 0,
      openHours: [],
      bookedMinutes: 0,
      openMinutes: 0,
      capacityUsedPct: 0,
      busiest: null,
    },
    retention: {
      newCustomers: 0,
      returningCustomers: 0,
      returningSharePct: 0,
      repeatCustomers: 0,
      topRepeat: [],
    },
  };
}
