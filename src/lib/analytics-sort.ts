/** Sorting the analytics tables by a column (spec R9). */
export type Direction = "ascending" | "descending";
export type Sort = { column: string; direction: Direction };

/** The column with the row's own name. The others hold figures. */
export const NAME_COLUMN = "name";

/** Rows without a value come last, whichever way it's sorted. */
export function sortRows<Row>(
  rows: readonly Row[],
  valueOf: (row: Row) => number | string | null,
  direction: Direction,
): Row[] {
  const sign = direction === "ascending" ? 1 : -1;
  return [...rows].sort((rowA, rowB) => {
    const [a, b] = [valueOf(rowA), valueOf(rowB)];
    if (a === null || b === null) return Number(a === null) - Number(b === null);
    if (typeof a === "string" || typeof b === "string") {
      return sign * String(a).localeCompare(String(b), "en", { sensitivity: "base" });
    }
    return sign * (a - b);
  });
}

export function nextSort(sort: Sort, column: string): Sort {
  if (sort.column === column) {
    return { column, direction: sort.direction === "ascending" ? "descending" : "ascending" };
  }
  return { column, direction: column === NAME_COLUMN ? "ascending" : "descending" };
}
