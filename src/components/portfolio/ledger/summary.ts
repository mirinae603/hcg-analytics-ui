// A figure of GET /kpi/<key>/summary (the generic KPI page's headline and summary): each field's
// aggregates; a count reads the distinct values, and the sum stands in when the aggregate asked for
// is absent.
//
// Pure (no React): tests/dashboard/consumptionForecasting loads it.
export type SummaryNode = { sum?: number; mean?: number; median?: number; count?: number; distinct?: number };
export type Summary = Record<string, SummaryNode | number | undefined> & { row_count?: number };

export function summaryValue(summary: Summary, field: string, agg: string): number {
  const node = summary[field];
  if (node == null || typeof node === "number") return Number(node ?? 0);
  return Number((agg === "count" ? node.distinct : (node as Record<string, number | undefined>)[agg] ?? node.sum) ?? 0);
}
