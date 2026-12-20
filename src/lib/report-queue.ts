/**
 * The order the daily job offers shops an AI report: no report yet first, then the oldest
 * report. Only a few are written each day, so a fixed order would leave later shops out.
 */
export function longestWaitingFirst(
  shopIds: string[],
  reports: { shop_id: string; created_at: string }[],
): string[] {
  const latestReportMs = new Map<string, number>();
  for (const report of reports) {
    const createdMs = Date.parse(report.created_at);
    latestReportMs.set(
      report.shop_id,
      Math.max(createdMs, latestReportMs.get(report.shop_id) ?? 0),
    );
  }
  return [...new Set(shopIds)].sort(
    (a, b) => (latestReportMs.get(a) ?? 0) - (latestReportMs.get(b) ?? 0),
  );
}
