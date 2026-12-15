// Typed access to the /formulary/* endpoints (backend app/api/formulary.py).
//
// The server does every sum and every percentage (ratio of sums, never an average of
// percentages), so nothing here recomputes a compliance figure — it only shapes the query
// and carries the answer. Percentages arrive as null when their denominator is 0 and must
// render as "—", never 0% or 100%.
//
// Every amount is cost in rupees, or units sold when the strip's Value ↔ Quantity switch asks for
// units (Basis=qty): the field names stay the same, and the answer's scope says which it is
// (measure.ts prints it accordingly).
import { useCallback, useEffect, useState } from "react";
import { ApiError, apiFetch } from "@/utils/api";
import type { Region } from "@/context/RegionContext";
import { basisParam, type Basis } from "@/context/BasisContext";
import {
  EMPTY_FILTERS, apiParams, oneSegment,
  type DashboardFilters, type FilterOptions, type MncPreset, type Option, type PayerGroupOption, type RegionOption, type UnitOption,
} from "@/lib/dashboardFilters";
import type { ConsumptionAnswer, MncAnswer } from "./consumption";

export type { ConsumptionAnswer, MncAnswer } from "./consumption";

export type View = "overview" | "consumption" | "mnc" | "doctors" | "items" | "scheme" | "rules";
export type Method = "pooled" | "mean";
export type Group = "A" | "B" | "C";
export type SchemeKind = "restricted" | "preferred";

export const VIEWS: { key: View; label: string }[] = [
  { key: "overview", label: "Overview" },
  { key: "consumption", label: "Consumption" },
  { key: "mnc", label: "MNC products" },
  { key: "doctors", label: "Doctors" },
  { key: "items", label: "Items" },
  { key: "scheme", label: "Scheme brands" },
  { key: "rules", label: "Brand rules" },
];

/** The tab named by a `?view=` query string; null when it names none, and the page then opens
 *  on the Overview. A link to a tab that no longer exists (the PAN units tab's `?view=pan`)
 *  names none. */
export function readView(search: string): View | null {
  const v = new URLSearchParams(search).get("view");
  return VIEWS.some((x) => x.key === v) ? (v as View) : null;
}

/** Page-level filters: the dashboards' shared ones (lib/dashboardFilters; a tab reads them as it
 *  applies them, shownFilters: its month resolved to the months it covers, a filter it does not
 *  apply cleared), the compliance method, and `basis`, the strip's Value ↔ Quantity switch,
 *  copied in by the page (never set from the filter strip): value when absent, so a caller that
 *  predates the switch asks for what it always did. */
export type Filters = DashboardFilters & { method: Method; basis?: Basis };

/** How each month's payers were found: by the bill's payer id in HCG's payer master ("id"), or,
 *  for a month whose sales file carries no payer id, by name (HCG's earlier method, no payer
 *  group). */
export type PayerMethod = "id" | "name";

/** The payer and MNC options every dashboard's meta sends (/formulary/meta, /revenue/meta,
 *  /spend/meta; backend app/api/line_filters.py): the payers the data holds, with their names;
 *  the payer groups under each (none for a payer with one group); HCG's MNC measures that hold
 *  several groups; and each month's payer method. Optional: an older API sends none. */
export type LineMeta = {
  payers?: string[];
  payer_options?: Option[];
  payer_groups?: (PayerGroupOption & { bucket_label?: string })[];
  mnc_presets?: MncPreset[];
  payer_methods?: Record<string, PayerMethod>;
};

/** The Payer, Payer group and MNC presets a page's filters offer, from its meta: the payers the
 *  data holds (an older API's bare keys otherwise), each named as every chart names it. */
export function lineOptions(meta: LineMeta): Pick<FilterOptions, "payers" | "payerGroups" | "mncPresets"> {
  const payers = meta.payer_options ?? (meta.payers ?? []).map((p) => ({ key: p, label: p }));
  return {
    payers: payers.map((o) => ({ key: o.key, label: payerLabel(o.key, o.label) })),
    payerGroups: (meta.payer_groups ?? []).map((g) => ({ bucket: g.bucket, key: g.key, label: g.label })),
    mncPresets: meta.mnc_presets ?? [],
  };
}

export type Meta = LineMeta & {
  months: string[];
  latest: string | null;
  month_labels?: Record<string, string>;
  hospitals?: { plant: string; name: string; his_code: string; his_name: string }[];
  /** The Unit and Region filters' lists: every unit with formulary data, with its region. */
  units?: UnitOption[];
  regions?: RegionOption[];
  types?: string[];
  segments?: { key: string; label: string }[];
  /** The material types the item-level tabs take: onco, non-onco and consumables. */
  consumption_segments?: Option[];
  /** The formulary statuses drug lines have (HCG's Item Master), for the Status filter. */
  statuses?: Option[];
  /** HCG's MNC list groups, for the MNC filter; [] until the MNC list is built. */
  mnc_groups?: Option[];
  /** HCG's MNC measures in HCG's order (Overall MNC products — the whole list — first), each a set
   *  of the groups above; [] until the MNC list is built. */
  mnc_measures?: { key: string; label: string; groups: string[] }[];
  /** Which MNC list the groups come from; null until it is built. */
  mnc_list?: { source_file?: string | null; built_at?: string | null; items?: number | null } | null;
  methods?: { key: string; label: string }[];
  /** The default budget, used for every hospital until HCG's PAN MIS has been read. */
  target_pct?: number;
  /** The PAN MIS workbook the unit budgets come from; null until it is read. */
  hcg_mis?: { file: string | null; period: string | null; built_at: string | null } | null;
  built_at?: string | null;
  sources?: Record<string, unknown>;
  /** The page's general notes, worded for drug cost; /formulary/meta?Basis=qty words the same
   *  notes for units (and adds the units note). The overview's ratio and method notes are these
   *  same strings for its basis, so a list of both drops the repeats. */
  notes?: string[];
};

/** The units and dashboard filters an answer was computed for, as the API echoes them. `plant` is
 *  "ALL", one code or "HC05,HC06" (`plant_name` "N hospitals" then; `his_name` for one unit
 *  only). `not_applied` names a filter sent that the endpoint does not apply, and why. */
export type ScopeEcho = {
  plant: string | null; plant_name: string | null; his_name: string | null;
  plants?: string[]; regions?: string[]; fy?: string[]; statuses?: string[]; mnc?: string[];
  not_applied?: { filter: string; why: string }[];
};

/** Formulary (A) / Out of Formulary (B) / Non Formulary (C) for one slice: cost, or units on
 *  the units view. */
export type Split = {
  compliance_pct: number | null;
  formulary: number;
  out_of_formulary: number;
  non_formulary: number;
  lines: number;
};
export type SchemeBlock = {
  cost: number;
  lines: number;
  share_pct: number | null;
  onco?: { cost: number; share_pct: number | null };
  non_onco?: { cost: number; share_pct: number | null };
};

/** One row of HCG's "Onco and Non Onco Formulary Consumption" table. Unlike the compliance %,
 *  every % here is value ÷ that row's total (Formulary + Out of formulary + Non formulary). */
export type ConsumptionRow = {
  segment: "onco" | "non-onco" | "all";
  formulary: number | null;
  out_of_formulary: number | null;
  non_formulary: number | null;
  total: number | null;
  formulary_pct: number | null;
  oof_pct: number | null;
  nf_pct: number | null;
  restricted_scheme: number | null;
  restricted_scheme_pct: number | null;
  preferred_scheme: number | null;
  preferred_scheme_pct: number | null;
  restricted_cash_tpa: number | null;
  restricted_cash_tpa_pct: number | null;
};

/** The unit split over every hospital together (by_hospital's own rows and filters, on the
 *  basis): the Total row under each unit's split. Its shares are the server's, a ratio of the
 *  summed amounts; null when the sum is 0. */
export type UnitMixTotal = {
  formulary: number;
  out_of_formulary: number;
  non_formulary: number;
  total: number;
  formulary_share_pct: number | null;
  oof_share_pct: number | null;
  nf_share_pct: number | null;
};

/** One payer group within a payer (HCG's 'Payer Group Mapping'): `key` is `<BUCKET>:<slug>`, the
 *  Payer group filter's. */
export type PayerGroupRow = {
  key: string; label: string; total: number; drugs: number; consumables: number;
  share_pct: number | null; compliance_pct: number | null;
};
/** One payer's consumption (the spend email's payer-wise view; HCG's S5 'Summary' sheet), with
 *  its payer groups ([] for a payer with one group). `label` and `groups` are absent from an older
 *  API. */
export type PayerRow = {
  payer: "CASH" | "CASH(TPA)" | "GOV" | "NOT IN PAYER MASTER" | "ALL" | string;
  label?: string;
  onco: number; non_onco: number; consumables: number; drugs: number; total: number;
  share_pct: number | null;
  onco_ip: number; onco_op: number; non_onco_ip: number; non_onco_op: number;
  formulary: number; out_of_formulary: number; non_formulary: number;
  compliance_pct: number | null;
  groups?: PayerGroupRow[];
};
export type PayerClassRow = {
  formulary_class: string; payer: string;
  onco_ip: number; onco_op: number; onco: number;
  non_onco_ip: number; non_onco_op: number; non_onco: number; total: number;
};

export type TrendRow = Split & {
  period: string; label: string; pooled_pct: number | null; mean_pct: number | null;
  budget_pct?: number | null; in_ratio?: number; total?: number;
};

/** Where a hospital's budget comes from: HCG's PAN MIS, or the default before it is read.
 *  "differs": the MIS sets the hospital a budget, but not one budget for the months selected (a
 *  mid-year change, or a span across the April financial-year boundary), so budget_pct is null
 *  and the answer's notes name each month's budget. Not the same as "no budget for this unit". */
export type BudgetSource = "hcg_mis" | "default" | "differs";

export type Overview = {
  /** `basis` is what every amount counts; `budget_judged` is false on units (no budget then,
   *  anywhere). Both are absent from an API that predates the switch: value, judged. */
  scope: ScopeEcho & {
    months: string[]; type: string; segment: string; payer: string; method: string;
    basis?: Basis; budget_judged?: boolean;
  };
  /** budget_pct is null for all hospitals together (HCG budgets each unit) and for a unit
   *  HCG sets no budget for. */
  headline: Split & { pooled_pct: number | null; mean_pct: number | null; onco_pct: number | null; non_onco_pct: number | null; total: number; in_ratio?: number; budget_pct?: number | null; budget_source?: BudgetSource | null };
  trend: TrendRow[];
  segments: (Split & { key: string; label: string })[];
  by_type: (Split & { type: string })[];
  /** Every unit for the same filters, whatever the hospital selector says. `total` and the three
   *  shares are the unit split: formulary, out of formulary and non formulary as parts of their
   *  sum (A + B + C), on the basis; null shares when that sum is 0. Absent from an older API. */
  by_hospital: (Split & {
    plant: string; name: string; his_code: string; his_name: string; rank: number; selected: boolean; budget_pct?: number | null;
    total?: number; formulary_share_pct?: number | null; oof_share_pct?: number | null; nf_share_pct?: number | null;
  })[];
  by_class: { formulary_class: string; formulary_group: string; cost: number; lines: number; share_pct: number | null }[];
  scheme: {
    restricted: SchemeBlock; preferred: SchemeBlock; restricted_cash_tpa?: SchemeBlock; gov_total: number;
    /** The drug spend (every payer) each scheme % divides by. */
    base?: { all: number; onco: number; non_onco: number };
  };
  // Added for the email-coverage work; absent on an older API, so every reader checks.
  consumption?: { scope_note?: string | null; rows: ConsumptionRow[] };
  by_payer?: { rows: PayerRow[]; classes: PayerClassRow[] };
  /** The same measure over every hospital for the same filters (a ratio of sums, as the
   *  headline is): the reference line where one unit is drawn among all of them. Absent from an
   *  API that does not send it, and the line is then not drawn. */
  network?: { compliance_pct: number | null } | null;
  /** Every unit together, for the Mix by unit table's Total row. Absent from an older API: no
   *  Total row then (it is never worked out here). */
  unit_mix_total?: UnitMixTotal | null;
  notes?: string[];
  data_as_of?: string | null;
};

export const DEFAULT_FILTERS: Filters = { ...EMPTY_FILTERS, method: "pooled", basis: "value" };

/** The formulary statuses (the Status filter's keys, backend app/api/item_tags.py STATUSES) the
 *  page names itself: the one that lowers compliance, and the two the doctor × item table holds
 *  (the only rows with a doctor drill). */
export const OUT_OF_FORMULARY = "out-of-formulary";
export const DOCTOR_STATUSES: readonly string[] = [OUT_OF_FORMULARY, "non-formulary"];

/** The global hospital selector as a `Plant=` value: the SAP code when there is one (HIS and
 *  SAP names differ for most sites), and 'ALL' for "All Plants". */
export function plantParam(region: Region): string {
  const v = region.code || region.name;
  return !v || v === "All Plants" ? "ALL" : v;
}

/** What the page's filters offer, from /formulary/meta: its units and regions, its months, the
 *  three material types (consumables are taken on the item-level tabs), the payers and their
 *  groups, the statuses drug lines have, and HCG's MNC groups with the measures holding several. */
export function optionsOf(meta: Meta): FilterOptions {
  return {
    units: meta.units ?? [],
    regions: meta.regions ?? [],
    months: meta.months ?? [],
    monthLabels: meta.month_labels ?? {},
    segments: meta.consumption_segments ?? meta.segments ?? [],
    statuses: meta.statuses ?? [],
    mnc: meta.mnc_groups ?? [],
    ...lineOptions(meta),
  };
}

/** Mean-of-ratios only exists across both segments; with one segment chosen it IS pooled. */
export const effectiveMethod = (f: Filters): Method => (oneSegment(f) ? "pooled" : f.method);

/** Query params for a tab's filters (the page's shownFilters for it). Plant travels separately
 *  (KpiTable's `plant`, unitsParam). The basis rides along only when it is units, so a value
 *  request is the same URL (and the same cache entry) it always was. */
export function filterParams(f: Filters, opts: { method?: boolean; payer?: boolean } = {}): Record<string, string> {
  const p = apiParams(opts.payer === false ? { ...f, payers: [] } : f);
  if (opts.method) p.Method = effectiveMethod(f);
  return { ...p, ...basisParam(f.basis ?? "value") };
}

/** The filters in value, whatever the strip's switch says. Brand rules are rupee measures (HCG
 *  sets them on spend, and their endpoints have no quantity version), so the Brand rules tab and
 *  its guidelines card always ask in rupees. */
export const valueOnly = (f: Filters): Filters => (f.basis && f.basis !== "value" ? { ...f, basis: "value" } : f);

export function toQuery(params: Record<string, string>): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) q.set(k, v);
  return q.toString();
}

/** A readable reason from an apiFetch failure (FastAPI sends {detail}). */
export function errText(e: unknown): string {
  return e instanceof Error && e.message ? e.message : "The request failed.";
}

/** Why a request failed: the HTTP status when there was one (503 = not built yet, 404 = nothing
 *  for this selection, 400 = a filter value the server refuses), which the Notice turns into
 *  words (hcg/notice statusNotice), and the server's reason for the data team. */
export type LoadError = { status: number | null; message: string };

/** The LoadError of an apiFetch failure. */
export const loadErrorOf = (e: unknown): LoadError => ({ status: e instanceof ApiError ? e.status : null, message: errText(e) });

export const getMeta = () => apiFetch<Meta>("/formulary/meta");

// Answers are cached per request for the life of the page, so moving between tabs that read
// the same answer (Overview and Scheme) does not refetch. A failure is dropped from the cache
// so the next visit retries.
export function cachedFetch<T>(cache: Map<string, Promise<T>>, path: string): Promise<T> {
  let p = cache.get(path);
  if (!p) {
    p = apiFetch<T>(path);
    cache.set(path, p);
    p.catch(() => cache.delete(path));
    if (cache.size > 40) cache.delete(cache.keys().next().value as string);
  }
  return p;
}

export type Fetched<T> = {
  data: T | null; error: LoadError | null; loading: boolean;
  /** The answer on screen is an earlier query's (a new one is on its way): set from the very
   *  render the query changes, before `loading` turns on, so a tab can dim it at once. */
  stale: boolean;
  /** Asks again (a failure is not cached): the Notice's Try again. */
  retry: () => void;
};
type FetchState<T> = Pick<Fetched<T>, "data" | "error" | "loading"> & { answered: string | null };

/** `get(query)` as state; keeps the previous answer on screen while a new one loads.
 *  `enabled: false` holds the request back (a drawer tab that is not open yet). `get` must be
 *  a module-level function: it is an effect dependency. */
export function useFetched<T>(get: (query: string) => Promise<T>, query: string, enabled = true): Fetched<T> {
  const [state, setState] = useState<FetchState<T>>({ data: null, error: null, loading: enabled, answered: null });
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  useEffect(() => {
    if (!enabled) return;
    let dead = false;
    setState((s) => ({ ...s, loading: true, error: null }));
    get(query)
      .then((d) => { if (!dead) setState({ data: d, error: null, loading: false, answered: query }); })
      .catch((e) => { if (!dead) setState({ data: null, error: loadErrorOf(e), loading: false, answered: query }); });
    return () => { dead = true; };
  }, [get, query, enabled, attempt]);
  const { answered, ...fetched } = state;
  return { ...fetched, stale: fetched.data != null && answered !== query, retry };
}

/** What a list endpoint answers beside its rows, for a header that states it: the column totals
 *  (Contract A `sums`) and any block of its own (/formulary/items' `compliance`). Asks for one row
 *  only; null until it arrives, or when the request fails. */
export function useTableHead<T extends object = object>(endpoint: string, params: Record<string, string>) {
  const url = `${endpoint}?${toQuery({ ...params, page: "0", page_size: "1" })}`;
  const [head, setHead] = useState<(T & { sums?: Record<string, number> | null }) | null>(null);
  useEffect(() => {
    let dead = false;
    setHead(null);
    apiFetch<T & { sums?: Record<string, number> | null }>(url)
      .then((d) => { if (!dead) setHead(d ?? null); })
      .catch(() => { if (!dead) setHead(null); });
    return () => { dead = true; };
  }, [url]);
  return head;
}

/** The column totals a list endpoint returns (Contract A `sums`); null until they arrive, or when
 *  the API sends none. */
export const useTableSums = (endpoint: string, params: Record<string, string>) => useTableHead(endpoint, params)?.sums ?? null;

/** The compliance of the items a /formulary/items list holds (whatever statuses it lists), on the
 *  basis: Formulary ÷ (Formulary + Out of formulary). */
export type ItemsCompliance = {
  formulary: number; out_of_formulary: number; non_formulary: number; pooled_pct: number | null; basis?: Basis; note?: string;
};

const overviewCache = new Map<string, Promise<Overview>>();
export const getOverview = (query: string) => cachedFetch(overviewCache, `/formulary/overview?${query}`);

/** The overview for `params`; `enabled: false` holds the request back. */
export const useOverview = (params: Record<string, string>, enabled = true) => useFetched(getOverview, toQuery(params), enabled);

// ── Consumption and MNC products (/formulary/consumption, /formulary/mnc) ──────
const consumptionCache = new Map<string, Promise<ConsumptionAnswer>>();
const getConsumption = (query: string) => cachedFetch(consumptionCache, `/formulary/consumption?${query}`);
/** IP and OP consumption by formulary status for `params`; keeps the last answer while loading. */
export const useConsumption = (params: Record<string, string>) => useFetched(getConsumption, toQuery(params));

const mncCache = new Map<string, Promise<MncAnswer>>();
const getMnc = (query: string) => cachedFetch(mncCache, `/formulary/mnc?${query}`);
/** HCG's MNC and immunotherapy measures for `params`; `enabled: false` (the list is not built)
 *  holds the request back. */
export const useMnc = (params: Record<string, string>, enabled = true) => useFetched(getMnc, toQuery(params), enabled);

// ── Brand rules (/formulary/rules/*, Task 4) ──────────────────────────────────
export type Verdict = "breach" | "watch" | "info";
export type RuleMeasure = {
  measure: string; label: string; verdict: Verdict; by_doctor: boolean;
  letters: string[]; payers: string[]; patient_types: string[]; alternatives: string[];
  rule_ref?: string | null; note?: string | null;
  cost: number; lines: number; share_pct: number | null;
  onco: { cost: number; share_pct: number | null };
  non_onco: { cost: number; share_pct: number | null };
  alternative: { yes: number; no: number; "not in list": number } | null;
};
export type RulesOverview = {
  scope: ScopeEcho & { months: string[]; type: string; segment: string };
  drug_spend: { total: number; onco: number; non_onco: number };
  measures: RuleMeasure[];
  selected: string;
  /** drug_spend = that month's / hospital's drug spend (every payer), the base of share_pct. */
  trend: { period: string; label: string; cost: number; share_pct: number | null; drug_spend?: number }[];
  by_hospital: { plant: string; name: string; his_code: string | null; his_name: string | null; cost: number; lines: number; share_pct: number | null; rank: number; selected: boolean; drug_spend?: number }[];
  notes?: string[];
  data_as_of?: string | null;
};

const rulesCache = new Map<string, Promise<RulesOverview>>();
const getRulesOverview = (query: string) => cachedFetch(rulesCache, `/formulary/rules/overview?${query}`);

/** The brand-rules overview for `params` (+ Measure); keeps the last answer while loading. */
export const useRulesOverview = (params: Record<string, string>) => useFetched(getRulesOverview, toQuery(params));

/** The payers (buckets) spelt out for a reader: every page's filters, charts and drawers name
 *  CASH(TPA) as "Insurance (TPA)"; credit bills whose payer id is not in HCG's payer master are
 *  "Not in payer master". GOV schemes keep their code, as HCG's reports print it. The server's
 *  labels (app/api/line_filters.py PAYER_LABELS: its columns, facets and scope chips) are the same;
 *  this map names the payers of the answers that send a code only (the charts' rows). */
const PAYER_LABELS: Record<string, string> = { CASH: "Cash", "CASH(TPA)": "Insurance (TPA)", "NOT IN PAYER MASTER": "Not in payer master" };
/** A payer's name: the page's own, else `fallback` (the server's), else the code. */
export const payerLabel = (p: string, fallback?: string) => PAYER_LABELS[p] ?? fallback ?? p;

/** "Aug-26" for '2026-08' (from meta), else the period itself. */
export const monthLabel = (meta: Meta | null, m: string) => meta?.month_labels?.[m] ?? m;

/** "Jun-26 – Aug-26" for a run of periods; one label for one period. */
export function monthsLabel(meta: Meta | null, months: string[]): string {
  if (!months.length) return "—";
  const s = [...months].sort();
  return s.length === 1 ? monthLabel(meta, s[0]) : `${monthLabel(meta, s[0])} – ${monthLabel(meta, s[s.length - 1])}`;
}

/** The row of the month before the selection's only month, from rows of every published month
 *  (oldest first); null when the selection is several months, or its first. What a figure is
 *  compared with when there is no budget. */
export function monthBefore<T extends { period: string }>(rows: T[], months: string[]): T | null {
  if (months.length !== 1) return null;
  const i = rows.findIndex((r) => r.period === months[0]);
  return i > 0 ? rows[i - 1] : null;
}

/** Points short of the 100% target — the out-of-formulary share for pooled. */
export const gapOf = (pct: number | null | undefined) => (pct == null ? null : Math.max(0, 100 - pct));

/** "FY 26-27" for '2026-08' (HCG's financial year runs April to March). */
export function fyOf(period: string): string {
  const y = Number(period.slice(0, 4)), m = Number(period.slice(5, 7));
  const s = m >= 4 ? y : y - 1;
  const yy = (n: number) => String(((n % 100) + 100) % 100).padStart(2, "0");
  return `FY ${yy(s)}-${yy(s + 1)}`;
}

/** Formulary + out of formulary: the amount the compliance % is a share of. The API sends it
 *  as `in_ratio`; an older API does not, and then the two terms are added here (a sum, not a ratio). */
export const inRatioOf = (s: { formulary: number; out_of_formulary: number; in_ratio?: number }) =>
  s.in_ratio ?? (Number(s.formulary) || 0) + (Number(s.out_of_formulary) || 0);

// The axis ceiling is shared with the ledger charts; re-exported so existing imports stand.
export { niceMax } from "@/components/portfolio/ledger/scale";
