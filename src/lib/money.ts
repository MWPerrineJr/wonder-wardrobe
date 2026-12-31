/** How the app writes money. Files and forms use plain numbers instead (csv.ts, money-input.ts). */

/** Always with cents: $40.00, $1,040.50. */
export function formatMoney(cents: number): string {
  return (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
}

/** Cents only when there are any: $40, $1,040.50. */
export function money(cents: number): string {
  return (cents / 100).toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: cents % 100 === 0 ? 0 : 2,
  });
}
