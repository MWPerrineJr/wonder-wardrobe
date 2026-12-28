/** Sales by service and by provider (spec R9). */

const BOOKED_STATUSES = new Set(["completed", "confirmed"]);

/** Not a cancellation or no-show, and not still waiting for a payment. */
export const isBooked = (booking: { status: string }): boolean =>
  BOOKED_STATUSES.has(booking.status);

export type SalesRow = {
  id: string;
  count: number;
  salesCents: number;
  averageCents: number;
  sharePct: number;
};

/** Highest first. */
export function bookedSales<Booking extends { status: string; price_cents: number }>(
  bookings: readonly Booking[],
  idOf: (booking: Booking) => string,
): SalesRow[] {
  const groups = new Map<string, { count: number; salesCents: number }>();
  for (const booking of bookings.filter(isBooked)) {
    const group = groups.get(idOf(booking)) ?? { count: 0, salesCents: 0 };
    group.count += 1;
    group.salesCents += booking.price_cents;
    groups.set(idOf(booking), group);
  }
  const totalCents = [...groups.values()].reduce((total, group) => total + group.salesCents, 0);
  return [...groups]
    .map(([id, { count, salesCents }]) => ({
      id,
      count,
      salesCents,
      averageCents: Math.round(salesCents / count),
      sharePct: totalCents === 0 ? 0 : (salesCents / totalCents) * 100,
    }))
    .sort((a, b) => b.salesCents - a.salesCents);
}
