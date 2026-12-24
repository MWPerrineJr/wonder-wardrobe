const AMOUNT = /^\$?(\d{1,3}(?:,\d{3})+|\d*)(?:\.(\d{1,2}))?$/;

/** An amount someone typed, in whole cents: null when it isn't one, 0 when it's empty. */
export function parseMoney(typed: string): number | null {
  const text = typed.trim();
  if (text === "") return 0;
  const match = AMOUNT.exec(text);
  if (!match || (!match[1] && !match[2])) return null;
  const dollars = Number((match[1] || "0").replaceAll(",", ""));
  return dollars * 100 + Number((match[2] ?? "").padEnd(2, "0"));
}

/** A percentage someone typed, in thousandths of a percent: 8.875 is 8875. */
export function parsePercent(typed: string): number | null {
  const match = /^(\d*)(?:\.(\d{1,3}))?%?$/.exec(typed.trim());
  if (!match) return null;
  if (!match[1] && !match[2]) return typed.trim() === "" ? 0 : null;
  return Number(match[1] || "0") * 1_000 + Number((match[2] ?? "").padEnd(3, "0"));
}

export function percentText(thousandths: number): string {
  return String(thousandths / 1_000);
}
