import { dbError } from "./db-error.ts";

/** The API returns at most 1,000 rows at a time, whatever the query's own limit says. */
export const PAGE_SIZE = 1000;

type Page<Row> = { data: Row[] | null; error: unknown };

/**
 * Loads a whole list a page at a time, so a total is never cut short. The query needs an
 * order that ends in a unique column: without one, a row can be repeated or skipped.
 */
export async function allPages<Row>(
  context: string,
  loadPage: (from: number, to: number) => PromiseLike<Page<Row>>,
): Promise<Row[]> {
  const rows: Row[] = [];
  for (;;) {
    const { data, error } = await loadPage(rows.length, rows.length + PAGE_SIZE - 1);
    if (error || !data) throw dbError(error, context);
    rows.push(...data);
    if (data.length < PAGE_SIZE) return rows;
  }
}
