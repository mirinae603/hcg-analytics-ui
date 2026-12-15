// The billing pages' arithmetic (v10 slice 4d: Revenue per Location, OP / IP split, Billable
// split, Revenue history): margin rates, the book rate and what is at stake against it, the
// channels by month, and the billable table's bucket counts. Margin is never netted against
// internal cost here.
//
// Pure (no React, relative imports only): tests/dashboard/consumptionForecasting loads it.
import { monthLabel } from "../../../lib/windows";

/** (revenue − cost) ÷ revenue, %; null with no revenue. */
export const rateOf = (rev: number, cost: number): number | null => (rev ? ((rev - cost) / rev) * 100 : null);
const n = (v: unknown) => Number(v) || 0;

export type SiteRow = { hospital: string; revenue?: number; cost?: number; qty?: number };
export type Site = { code: string; name: string; rev: number; cost: number; margin: number; rate: number; qty: number; stake: number; cum: number };

/** Each hospital's revenue, margin and rate, largest first, with its stake against the network's
 *  book rate (revenue × (its rate − the book rate)) and the running share of the revenue. */
export function sitesOf(rows: SiteRow[], names: Record<string, string>): { sites: Site[]; rev: number; margin: number; rate: number } {
  const base = rows.map((r) => {
    const rev = n(r.revenue), cost = n(r.cost);
    return { code: String(r.hospital), name: names[String(r.hospital)] ?? String(r.hospital), rev, cost, margin: rev - cost, rate: rateOf(rev, cost) ?? 0, qty: n(r.qty) };
  }).filter((s) => s.rev > 0).sort((a, b) => b.rev - a.rev);
  const rev = base.reduce((s, x) => s + x.rev, 0), margin = base.reduce((s, x) => s + x.margin, 0);
  const rate = rev ? (margin / rev) * 100 : 0;
  let run = 0;
  const sites = base.map((s) => { run += s.rev; return { ...s, stake: s.margin - s.rev * (rate / 100), cum: rev ? (run / rev) * 100 : 0 }; });
  return { sites, rev, margin, rate };
}

export type ChannelRow = { patient: string; month: string; revenue?: number; cost?: number };
export type ChannelMonth = { month: string; label: string; ipr: number; opr: number; ipRate: number | null; opRate: number | null; gap: number | null };

/** Inpatient and outpatient by month (revenue, rate and the gap between the rates, in points), and
 *  their totals, shares, rates and the book rate of both together. */
export function channelsOf(raw: ChannelRow[]) {
  const months = [...new Set(raw.map((r) => String(r.month)))].sort();
  const at = (p: string, m: string) => raw.find((r) => r.patient === p && String(r.month) === m);
  const rows: ChannelMonth[] = months.map((m) => {
    const ip = at("IP", m), op = at("OP", m);
    const ipr = n(ip?.revenue), ipc = n(ip?.cost), opr = n(op?.revenue), opc = n(op?.cost);
    const ipRate = rateOf(ipr, ipc), opRate = rateOf(opr, opc);
    return { month: m, label: monthLabel(m.slice(0, 7)), ipr, opr, ipRate, opRate, gap: ipRate != null && opRate != null ? ipRate - opRate : null };
  });
  const sum = (p: string, k: "revenue" | "cost") => raw.filter((r) => r.patient === p).reduce((a, r) => a + n(r[k]), 0);
  const IPR = sum("IP", "revenue"), OPR = sum("OP", "revenue"), IPC = sum("IP", "cost"), OPC = sum("OP", "cost");
  const tot = IPR + OPR;
  return {
    rows, IPR, OPR, tot,
    ipShare: tot ? (IPR / tot) * 100 : 0, opShare: tot ? (OPR / tot) * 100 : 0,
    ipRate: rateOf(IPR, IPC) ?? 0, opRate: rateOf(OPR, OPC) ?? 0, bookRate: rateOf(tot, IPC + OPC) ?? 0,
  };
}

export type Facets = { facets?: { field: string; values: { value: string; count: number }[] }[] };

/** The scope facet's counts by bucket, or null when the answer has none (counts unknown, never 0). */
export function scopeCounts(d: Facets | null): Record<string, number> | null {
  const f = d?.facets?.find((x) => x.field === "scope");
  if (!f || !Array.isArray(f.values)) return null;
  return Object.fromEntries(f.values.map((v) => [String(v.value), Number(v.count) || 0]));
}

export type StakeTotals = { revenue?: number; margin?: number; margin_pct?: number };
export type Stake = { name: string; revenue: number; margin: number; qty: number; margin_pct: number; at_stake: number; resid: boolean };

/** Each entity's margin at stake against the book rate (revenue × (its rate − the book's)), largest
 *  first, with the rest of the revenue as one residual row ("All other hospitals (n)") so a top N
 *  never passes itself off as the whole ranking. `all` is how many there are in all. */
export function stakesOf(src: { name: string; revenue: number; margin: number; qty?: number; margin_pct: number }[], t: StakeTotals, all: number, noun: string): Stake[] {
  const book = n(t.margin_pct);
  const base: Stake[] = src.map((r) => ({ name: r.name, revenue: n(r.revenue), margin: n(r.margin), qty: n(r.qty), margin_pct: n(r.margin_pct), resid: false, at_stake: n(r.margin) - (n(r.revenue) * book) / 100 }));
  const restRev = n(t.revenue) - base.reduce((s, r) => s + r.revenue, 0);
  const restMar = n(t.margin) - base.reduce((s, r) => s + r.margin, 0);
  if (restRev > 0.005 * n(t.revenue)) {
    base.push({ name: `All other ${noun} (${Math.max(all - base.length, 0).toLocaleString("en-IN")})`, revenue: restRev, margin: restMar, qty: 0, margin_pct: (restMar / restRev) * 100, resid: true, at_stake: restMar - (restRev * book) / 100 });
  }
  return base.sort((a, b) => b.at_stake - a.at_stake);
}
