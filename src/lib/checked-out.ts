type SaleEntry = { kind: string };

/** An appointment is checked out while one of its sales isn't voided (R31). */
export function isCheckedOut(sales: readonly SaleEntry[]): boolean {
  const count = (kind: string) => sales.filter((sale) => sale.kind === kind).length;
  return count("sale") > count("void");
}

/** Whether a completed appointment has money no total knows about. One paid in full online doesn't. */
export function isMissingSale(booking: {
  price_cents: number;
  amount_paid_cents: number;
  sales: readonly SaleEntry[];
}): boolean {
  return booking.amount_paid_cents < booking.price_cents && !isCheckedOut(booking.sales);
}
