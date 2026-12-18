// The search box over a list already in hand (a drawer's few hundred rows, the forecast
// catalogue): the rows whose words hold the query, in any case; every row for an empty query.
//
// Pure (no React): tests/dashboard/consumptionForecasting loads it.
export function matching<T>(rows: readonly T[], q: string, text: (r: T) => string): T[] {
  const ql = q.trim().toLowerCase();
  return ql ? rows.filter((r) => text(r).toLowerCase().includes(ql)) : [...rows];
}
