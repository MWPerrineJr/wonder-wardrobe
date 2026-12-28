/** The parts the downloaded files share (spec R32, R33). */

/** Rows end the way spreadsheets expect; cells with commas, quotes or line breaks are quoted. */
export function csvText(rows: readonly (readonly string[])[]): string {
  return rows.map((row) => `${row.map(quoted).join(",")}\r\n`).join("");
}

export function dollars(cents: number): string {
  return (cents / 100).toFixed(2);
}

/** Spreadsheets run a cell that starts like this as a formula; an apostrophe makes it text. */
export function safeText(value: string): string {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

export function itemLabel(item: { name: string; quantity: number }): string {
  const quantity = Math.abs(item.quantity);
  return quantity === 1 ? item.name : `${quantity} x ${item.name}`;
}

function quoted(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}
