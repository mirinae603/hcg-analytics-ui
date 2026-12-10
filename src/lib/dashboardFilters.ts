// The filters the three dashboards share (Formulary Compliance, Spend Analysis, IP & OP Revenue):
// their state, how a link carries them, how each tab fits them to the options it has, the query
// parameters they become, and the selection in words.
//
// One parameter per filter in the address bar and in the API, a comma list for several values
// (?unit=HC05,HC06&region=Karnataka&fy=2026-27&month=2026-07,2026-08&type=IP&segment=onco
// &payer=GOV&pgroup=GOV:cghs&status=out-of-formulary&mnc=mnc-immuno&item=101158), or a "|" list
// where the values are names that may hold a comma (&mfr=PFIZER|ZYDUS&generic=VITAMIN B1, B6, B12).
// An empty list is every value, and so is
// picking every value, so a default leaves its parameter out of the link and of the request (and
// the request keeps the cache key it always had). The names are the ones the Executive overview's
// drill links already carry (?month=&type=&segment=), so those links open here unchanged.
//
// The month: "" is the default (the tab's latest month, or every month of the years picked),
// "ALL" every month, otherwise a comma list of YYYY-MM. Each tab resolves it against its own
// months (Spend's purchase sections have months of their own), so a month picked on one tab never
// asks another tab for a month it does not hold.
//
// Pure (no React, relative imports only): the node tests load it.
import { fyLabel, fyOptions, monthsIn, parseFy } from "./fiscalYear";
import { WHY, type Applicability, type FilterKey } from "./filterApplicability";

export type PatientType = "ALL" | "IP" | "OP";

export type DashboardFilters = {
  /** SAP plant codes; [] = every unit (of the regions picked). */
  units: string[];
  /** Region labels as HCG spells them (app/data/reference/plant_region.csv), plus "Not assigned". */
  regions: string[];
  /** Financial-year keys ('2026-27'). */
  fys: string[];
  /** "" = the default (latest, or every month of the years picked), "ALL", or "2026-06,2026-07". */
  month: string;
  type: PatientType;
  /** Material types: onco, non-onco, consumables. */
  segments: string[];
  payers: string[];
  /** Payer groups within the payers picked (HCG's 'Payer Group Mapping'), as `<BUCKET>:<slug>`
   *  keys ("GOV:cghs"): a payer with none of its groups picked stays whole (backend
   *  app/api/line_filters.py). */
  payerGroups: string[];
  /** Formulary statuses: formulary, non-formulary, out-of-formulary, not-in-master. */
  statuses: string[];
  /** MNC list groups: mnc-immuno, indian-immuno, mnc-other, not-listed. */
  mnc: string[];
  /** The search picks, each narrowing to the items it selects (fields AND, values OR): SAP
   *  material codes, manufacturer names and generic (molecule) names as /search/options names
   *  them. */
  items: string[];
  manufacturers: string[];
  generics: string[];
};

export const EMPTY_FILTERS: DashboardFilters = {
  units: [], regions: [], fys: [], month: "", type: "ALL", segments: [], payers: [], payerGroups: [], statuses: [], mnc: [],
  items: [], manufacturers: [], generics: [],
};

/** Each filter's name in the address bar. */
export const URL_KEYS = {
  units: "unit", regions: "region", fys: "fy", month: "month", type: "type",
  segments: "segment", payers: "payer", payerGroups: "pgroup", statuses: "status", mnc: "mnc",
  items: "item", manufacturers: "mfr", generics: "generic",
} as const;

export const LIST_SEP = ",";
/** The separator of a list of names (manufacturers, generics), which may hold a comma
 *  ("VITAMIN B1, B6, B12"); the backend refuses a name holding it. */
export const NAME_SEP = "|";
/** At most this many values per search filter, as the backend's SEARCH_MAX_PICKS. */
export const SEARCH_MAX_PICKS = 50;
const PERIOD = /^\d{4}-(0[1-9]|1[0-2])$/;
const PLANT = /^[A-Z]{2}\d{2}$/;
const MATERIAL = /^\d{5,8}$/;
const PAYER_GROUP = /^([^:]+):([a-z0-9-]+)$/;

type ListKey = "units" | "regions" | "fys" | "segments" | "payers" | "payerGroups" | "statuses" | "mnc" | "items" | "manufacturers" | "generics";
const LIST_KEYS: readonly ListKey[] = ["units", "regions", "fys", "segments", "payers", "payerGroups", "statuses", "mnc", "items", "manufacturers", "generics"];
/** The search filters, each typed ahead against /search/options. */
export type SearchKey = "items" | "manufacturers" | "generics";
const SEARCH_KEYS: readonly SearchKey[] = ["items", "manufacturers", "generics"];
/** Each list's separator, in the link and in the request. */
export const LIST_SEP_OF: Record<ListKey, string> = {
  units: LIST_SEP, regions: LIST_SEP, fys: LIST_SEP, segments: LIST_SEP, payers: LIST_SEP, payerGroups: LIST_SEP,
  statuses: LIST_SEP, mnc: LIST_SEP, items: LIST_SEP, manufacturers: NAME_SEP, generics: NAME_SEP,
};

/** The payer (bucket) a payer-group key is under: "GOV" for "GOV:cghs". */
export const bucketOf = (groupKey: string): string => groupKey.slice(0, groupKey.indexOf(":"));

/** How a link's value is read, per list: the spelling the options use, or null for a value that
 *  cannot be one. Whether the tab offers it is fitFilters' to check. */
const READ: Record<ListKey, (s: string) => string | null> = {
  units: (s) => (PLANT.test(s.toUpperCase()) ? s.toUpperCase() : null),
  regions: (s) => s,
  fys: parseFy,
  segments: (s) => s.toLowerCase(),
  payers: (s) => s.toUpperCase(),
  payerGroups: (s) => {
    const m = PAYER_GROUP.exec(s.trim().replace(/:\s*/, ":").toLowerCase());
    return m ? `${m[1].trim().toUpperCase()}:${m[2]}` : null;
  },
  statuses: (s) => s.toLowerCase(),
  mnc: (s) => s.toLowerCase(),
  items: (s) => (MATERIAL.test(s) ? s : null),
  manufacturers: (s) => s.replace(/\s+/g, " "),
  generics: (s) => s.replace(/\s+/g, " "),
};

const parts = (v: string | null | undefined, sep = LIST_SEP) => (v ?? "").split(sep).map((s) => s.trim()).filter(Boolean);
const unique = (xs: string[]) => [...new Set(xs)];

function readMonth(v: string | null): string | null {
  const s = v?.trim();
  if (!s) return null;
  if (s.toUpperCase() === "ALL") return "ALL";
  const months = unique(parts(s).filter((m) => PERIOD.test(m))).sort();
  return months.length ? months.join(LIST_SEP) : null;
}

/** The filters a link (a location's "?…") asks for: only what it holds, so a link without a
 *  filter leaves the page's own as it is. */
export function readFilters(search: string): Partial<DashboardFilters> {
  const q = new URLSearchParams(search);
  const out: Partial<DashboardFilters> = {};
  for (const k of LIST_KEYS) {
    const v = unique(parts(q.get(URL_KEYS[k]), LIST_SEP_OF[k]).map(READ[k]).filter((x): x is string => !!x));
    if (v.length) out[k] = (SEARCH_KEYS as readonly string[]).includes(k) ? v.slice(0, SEARCH_MAX_PICKS) : v;
  }
  const month = readMonth(q.get(URL_KEYS.month));
  if (month) out.month = month;
  const type = q.get(URL_KEYS.type)?.trim().toUpperCase();
  if (type === "IP" || type === "OP") out.type = type;
  return out;
}

/** Writes the filters into `url` the way a link carries them. A default leaves its parameter out:
 *  an empty list, both patient types, and the month when it is the default or the latest month
 *  alone with no year picked (the page opens on the latest anyway, and next month's link should
 *  open on next month). */
export function writeFilters(url: URL, f: DashboardFilters, o: { latest: string | null }): void {
  const set = (key: string, value: string) => (value ? url.searchParams.set(key, value) : url.searchParams.delete(key));
  for (const k of LIST_KEYS) set(URL_KEYS[k], f[k].join(LIST_SEP_OF[k]));
  set(URL_KEYS.month, !f.fys.length && f.month === o.latest ? "" : f.month);
  set(URL_KEYS.type, f.type === "ALL" ? "" : f.type);
}

// ─────────────────────────────────────────────────────────────────────────────
// Options and fitting
// ─────────────────────────────────────────────────────────────────────────────
export type Option = { key: string; label: string };
export type UnitOption = { plant: string; name: string; his_name?: string | null; region: string };
export type RegionOption = { key: string; label: string; units: string[] };
/** A payer group, under the payer (bucket) it belongs to; a group HCG lists under two payers
 *  (Corporate PSU) is one option per payer. Payers with one group (Cash, Not in payer master) have
 *  none: their payer is the pick. */
export type PayerGroupOption = { bucket: string; key: string; label: string };
/** An MNC measure holding several MNC groups ("Overall MNC products"), offered as a preset. */
export type MncPreset = { key: string; label: string; groups: string[] };
/** An option with the muted words after it (the payer a group is under). */
export type HintedOption = Option & { hint?: string };

/** What a tab offers, from its own meta answer: every list as the API sends it. `months` oldest
 *  first. */
export type FilterOptions = {
  units: UnitOption[];
  regions: RegionOption[];
  months: string[];
  monthLabels: Record<string, string>;
  segments: Option[];
  payers: Option[];
  payerGroups: PayerGroupOption[];
  statuses: Option[];
  mnc: Option[];
  mncPresets: MncPreset[];
};

/** `picked` in `allowed`'s order; [] when every allowed value is picked (no filter). */
function keepIn(picked: readonly string[], allowed: readonly string[]): string[] {
  const want = new Set(picked);
  const kept = allowed.filter((k) => want.has(k));
  return kept.length === allowed.length ? [] : kept;
}

/** The values a list filter can take on a tab: its options, less those the tab's rule leaves out. */
function allowedOf(options: readonly Option[], key: FilterKey, applies?: Applicability): string[] {
  const rule = applies?.[key];
  const keys = options.map((o) => o.key);
  return rule?.applies && rule.only ? keys.filter((k) => rule.only!.includes(k)) : keys;
}

/** The units a region pick leaves (every unit when no region is picked). */
export function unitsOfRegions(o: Pick<FilterOptions, "units" | "regions">, regions: readonly string[]): UnitOption[] {
  if (!regions.length) return o.units;
  const inRegions = new Set(o.regions.filter((r) => regions.includes(r.key)).flatMap((r) => r.units));
  return o.units.filter((u) => inRegions.has(u.plant));
}

/** The filters as a tab can take them: values it does not offer are dropped (a unit outside the
 *  regions picked, a year it has no month of, a month outside the years, a material type its rule
 *  leaves out), every list in the options' order (the years oldest first), and a list that holds
 *  every value it can take becomes [] (no filter); not the years, whose pick means their every
 *  month. A month list that empties goes back to the default (""). A filter the tab does not
 *  apply keeps its value: the page holds it for the tabs that do. */
export function fitFilters(f: DashboardFilters, o: FilterOptions, applies?: Applicability): DashboardFilters {
  const on = (k: FilterKey) => !applies || applies[k].applies;
  const regionKey = new Map(o.regions.map((r) => [r.key.toLowerCase(), r.key]));
  const regions = keepIn(f.regions.map((r) => regionKey.get(r.toLowerCase()) ?? r), o.regions.map((r) => r.key));
  const units = keepIn(f.units, unitsOfRegions(o, regions).map((u) => u.plant));
  // Every year picked is still a pick (their every month), unlike the other lists.
  const fys = fyOptions(o.months).map((y) => y.key).filter((k) => f.fys.includes(k)).sort();
  const pool = monthsIn(o.months, fys);
  const picked = f.month && f.month !== "ALL" ? pool.filter((m) => f.month.split(LIST_SEP).includes(m)) : [];
  const month = f.month === "ALL" ? "ALL" : picked.join(LIST_SEP);
  const list = (k: "segments" | "payers" | "statuses" | "mnc", key: FilterKey, opts: Option[]) =>
    (on(key) ? keepIn(f[k], allowedOf(opts, key, applies)) : f[k]);
  const payers = list("payers", "payer", o.payers);
  // Only the payers the tab applies decide its groups: a payer held for other tabs while this one
  // locks Payer must not (the tab's fixed payers do: the scheme views' GOV).
  const groupBuckets = impliedBuckets({ payers: on("payer") ? payers : [] }, applies);
  return {
    units, regions, fys, month, type: f.type,
    segments: list("segments", "segment", o.segments),
    payers,
    payerGroups: on("payerGroup") ? fitPayerGroups(f.payerGroups, o, groupBuckets) : f.payerGroups,
    statuses: list("statuses", "status", o.statuses),
    mnc: list("mnc", "mnc", o.mnc),
    // The server checks search picks (an unknown one is a 400 naming it); the chip asks for their
    // names and drops a pick the data no longer holds (SearchSelectFilter, searchSelect.reconcilePicks).
    items: f.items, manufacturers: f.manufacturers, generics: f.generics,
  };
}

/** The payer-group picks a tab can take: only groups it offers, under the payers in play
 *  (`buckets`), in the options' order; a payer whose every group is picked is the payer whole, so
 *  its groups are dropped (the request then keeps the cache key it always had). */
function fitPayerGroups(picked: readonly string[], o: Pick<FilterOptions, "payerGroups">, buckets: readonly string[]): string[] {
  const want = new Set(picked);
  const offered = o.payerGroups.filter((g) => buckets.includes(g.bucket));
  const kept = offered.filter((g) => want.has(g.key));
  const whole = new Set(buckets.filter((b) => {
    const of = offered.filter((g) => g.bucket === b);
    return of.length > 0 && of.every((g) => want.has(g.key));
  }));
  return kept.filter((g) => !whole.has(g.bucket)).map((g) => g.key);
}

/** The payers (buckets) whose groups the Payer group filter offers on a tab: the payers picked;
 *  with none picked, the tab's fixed payers (the payerGroup rule's `only`: the scheme views' GOV,
 *  Cash & TPA's two) when its Payer rule is fixed or locked; else none, and the filter waits for a
 *  payer to be picked. */
export function impliedBuckets(f: Pick<DashboardFilters, "payers">, applies?: Applicability): string[] {
  if (f.payers.length) return [...f.payers];
  const payer = applies?.payer, group = applies?.payerGroup;
  const fixed = !!payer && (!payer.applies || !!payer.only);
  return fixed && group?.applies && group.only ? [...group.only] : [];
}

/** What the Payer group chip offers: the groups of the payers in play (impliedBuckets), each with
 *  its payer's name as a hint (a group under two payers is listed under each), or, when there is
 *  none to offer, why it is locked (`locked`) and what the locked chip shows (`shows`). */
export function payerGroupChoices(o: Pick<FilterOptions, "payers" | "payerGroups">, f: Pick<DashboardFilters, "payers">,
  applies?: Applicability): { options: HintedOption[]; locked?: string; shows?: string } {
  const buckets = impliedBuckets(f, applies);
  if (!buckets.length) return { options: [], locked: WHY.payerGroupNeedsPayer, shows: "Pick a payer first" };
  const payerName = (b: string) => o.payers.find((p) => p.key === b)?.label ?? b;
  const options = o.payerGroups.filter((g) => buckets.includes(g.bucket)).map((g) => ({ key: g.key, label: g.label, hint: payerName(g.bucket) }));
  return options.length ? { options } : { options, locked: WHY.payerGroupOneGroup, shows: "One group" };
}

/** The months a selection covers among `months` (oldest first): the months picked, every month
 *  (of the years picked) for ALL, and for the default every month of the years picked or, with
 *  no year, the latest. */
export function shownMonths(f: Pick<DashboardFilters, "month" | "fys">, months: readonly string[]): string[] {
  const pool = monthsIn(months, f.fys);
  if (f.month === "ALL") return pool;
  const want = f.month ? f.month.split(LIST_SEP) : [];
  const picked = pool.filter((m) => want.includes(m));
  if (picked.length) return picked;
  return f.fys.length ? pool : months.slice(-1);
}

/** The months a selection covers as one Month= value: "ALL" for every month with no year picked,
 *  else the months themselves; "" when the tab has no month. */
export function monthValue(f: Pick<DashboardFilters, "month" | "fys">, months: readonly string[]): string {
  const list = shownMonths(f, months);
  return !f.fys.length && list.length > 1 && list.length === months.length ? "ALL" : list.join(LIST_SEP);
}

/** The filters as a tab shows and applies them: fitted to its options and rule, with the month
 *  resolved to the months it covers (never "" while the tab has months), and every filter the tab
 *  does not apply cleared, so nothing below can send it. What the tab's panels and requests read
 *  (the page keeps its own filters as picked, for the tabs that do apply them). */
export function shownFilters<F extends DashboardFilters>(f: F, o: FilterOptions, applies?: Applicability): F {
  const fitted = fitFilters(f, o, applies);
  const off = (k: FilterKey) => !!applies && !applies[k].applies;
  return {
    ...f, ...fitted,
    month: monthValue(fitted, o.months),
    regions: off("region") ? [] : fitted.regions,
    units: off("unit") ? [] : fitted.units,
    type: off("type") ? "ALL" : fitted.type,
    segments: off("segment") ? [] : fitted.segments,
    payers: off("payer") ? [] : fitted.payers,
    payerGroups: off("payerGroup") ? [] : fitted.payerGroups,
    statuses: off("status") ? [] : fitted.statuses,
    mnc: off("mnc") ? [] : fitted.mnc,
    items: off("item") ? [] : fitted.items,
    manufacturers: off("manufacturer") ? [] : fitted.manufacturers,
    generics: off("generic") ? [] : fitted.generics,
  };
}

/** The query parameters of a tab's filters, only those that narrow: Month, FY, Region, Type,
 *  Segment, Payer, PayerGroup, Status, Mnc, Item, Manufacturer, Generic; with `applies`, only the
 *  filters the tab applies (and the values its rule allows: for a payer group, the payers it may be
 *  under). A tab's shownFilters already hold nothing else, so they need no `applies`. The unit
 *  travels on its own (`Plant`, unitsParam: KpiTable's `plant`). */
export function apiParams(f: DashboardFilters, applies?: Applicability): Record<string, string> {
  const p: Record<string, string> = {};
  const put = (key: FilterKey, param: string, values: readonly string[], sep = LIST_SEP, ruled: (v: string) => string = (v) => v) => {
    const rule = applies?.[key] ?? { applies: true };
    if (!rule.applies) return;
    const v = rule.only ? values.filter((x) => rule.only!.includes(ruled(x))) : values;
    if (v.length) p[param] = v.join(sep);
  };
  if (f.month) p.Month = f.month;
  put("year", "FY", f.fys);
  put("region", "Region", f.regions);
  if ((applies?.type.applies ?? true) && f.type !== "ALL") p.Type = f.type;
  put("segment", "Segment", f.segments);
  put("payer", "Payer", f.payers);
  put("payerGroup", "PayerGroup", f.payerGroups, LIST_SEP_OF.payerGroups, bucketOf);
  put("status", "Status", f.statuses);
  put("mnc", "Mnc", f.mnc);
  put("item", "Item", f.items, LIST_SEP_OF.items);
  put("manufacturer", "Manufacturer", f.manufacturers, LIST_SEP_OF.manufacturers);
  put("generic", "Generic", f.generics, LIST_SEP_OF.generics);
  return p;
}

/** A list filter as one value: "ALL", one key, or "HC05,HC06". */
export const listParam = (values: readonly string[]): string => (values.length ? values.join(LIST_SEP) : "ALL");

/** The units as one Plant= value: "ALL", one code, or "HC05,HC06". */
export const unitsParam = listParam;

/** The list filters the AI chat's page context carries, as the screen applies them. Segment and
 *  payer are "ALL", one key or a comma list: the backend (app/ai/page_context.py) passes one value
 *  on to the report tools and names a list as a screen filter they cannot apply, so a pick of two
 *  payers is never read as every payer. Region, payer group, status, MNC group, year and the
 *  search picks are left out when none is picked; manufacturers and generics are "|" lists, as in
 *  the request. A page with its own payer rule (Scheme brands, Brand rules, Spend) overrides payer. */
export function aiListFilters(f: Pick<DashboardFilters, "segments" | "payers" | "payerGroups" | "regions" | "statuses" | "mnc" | "fys" | SearchKey>) {
  return {
    segment: listParam(f.segments),
    payer: listParam(f.payers),
    region: f.regions.join(LIST_SEP) || undefined,
    pgroup: f.payerGroups.join(LIST_SEP_OF.payerGroups) || undefined,
    status: f.statuses.join(LIST_SEP) || undefined,
    mnc: f.mnc.join(LIST_SEP) || undefined,
    fy: f.fys.join(LIST_SEP) || undefined,
    item: f.items.join(LIST_SEP_OF.items) || undefined,
    mfr: f.manufacturers.join(LIST_SEP_OF.manufacturers) || undefined,
    generic: f.generics.join(LIST_SEP_OF.generics) || undefined,
  };
}

/** Exactly one segment of the drug pair picked: the compliance ratio then has one segment, so its
 *  pooled and mean methods are the same. */
export const oneSegment = (f: Pick<DashboardFilters, "segments">): string | null => (f.segments.length === 1 ? f.segments[0] : null);

// ─────────────────────────────────────────────────────────────────────────────
// In words
// ─────────────────────────────────────────────────────────────────────────────
/** One or two names joined, or "N <noun>" for more. */
function listWords(keys: readonly string[], opts: readonly Option[], noun: string): string {
  const label = (k: string) => opts.find((o) => o.key === k)?.label ?? k;
  return keys.length <= 2 ? keys.map(label).join(" + ") : `${keys.length} ${noun}`;
}

/** A count with its noun: "1 item", "3 items". */
const counted = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The units in words: one unit's HCG (HIS) name, "Karnataka · 3 units", "Karnataka", or
 *  "All hospitals". */
export function whereWords(f: Pick<DashboardFilters, "units" | "regions">, o: Pick<FilterOptions, "units" | "regions">): string {
  if (f.units.length === 1) {
    const u = o.units.find((x) => x.plant === f.units[0]);
    return u?.his_name || u?.name || f.units[0];
  }
  const regions = f.regions.length ? listWords(f.regions, o.regions, "regions") : null;
  if (f.units.length > 1) return [regions, `${f.units.length} units`].filter(Boolean).join(" · ");
  return regions ?? "All hospitals";
}

/** Months in words: "Aug-26", "Jun-26 – Aug-26" for a run of the tab's months, "Jun-26, Aug-26"
 *  for a few apart, else "5 months". */
export function monthsWords(list: readonly string[], o: Pick<FilterOptions, "months" | "monthLabels">): string {
  if (!list.length) return "—";
  const label = (m: string) => o.monthLabels[m] ?? m;
  const at = list.map((m) => o.months.indexOf(m));
  const run = at.every((i, n) => i >= 0 && (n === 0 || i === at[n - 1] + 1));
  if (list.length === 1) return label(list[0]);
  if (run) return `${label(list[0])} – ${label(list[list.length - 1])}`;
  return list.length <= 3 ? list.map(label).join(", ") : `${list.length} months`;
}

/** The selection a tab shows, in words, for the right end of its filter strip: "Karnataka ·
 *  3 units · FY 2026-27: Jun-26 – Aug-26 · IP only · Onco · GOV · Payer group: CGHS · Out of
 *  formulary · MNC immunotherapy · 2 items · PFIZER · PACLITAXEL". Only the filters the tab
 *  applies; `extra` words go after (a page's own: the method, "₹ in lakhs"). `f` is the tab's
 *  shown filters (shownFilters). Manufacturers and generics are their own names. */
export function selectionWords(f: DashboardFilters, o: FilterOptions, applies: Applicability, extra: (string | null | undefined)[] = []): string {
  const on = (k: FilterKey) => applies[k].applies;
  const months = monthsWords(shownMonths(f, o.months), o);
  const when = f.fys.length ? `${f.fys.map(fyLabel).join(" + ")}: ${months}` : months;
  return [
    whereWords(f, o),
    when,
    on("type") && f.type !== "ALL" ? `${f.type} only` : null,
    on("segment") && f.segments.length ? listWords(f.segments, o.segments, "material types") : null,
    on("payer") && f.payers.length ? listWords(f.payers, o.payers, "payers") : null,
    on("payerGroup") && f.payerGroups.length
      ? (f.payerGroups.length <= 2 ? `Payer group: ${listWords(f.payerGroups, o.payerGroups, "")}` : `${f.payerGroups.length} payer groups`) : null,
    on("status") && f.statuses.length ? listWords(f.statuses, o.statuses, "statuses") : null,
    on("mnc") && f.mnc.length ? listWords(f.mnc, o.mnc, "MNC groups") : null,
    on("item") && f.items.length ? counted(f.items.length, "item", "items") : null,
    on("manufacturer") && f.manufacturers.length ? listWords(f.manufacturers, [], "manufacturers") : null,
    on("generic") && f.generics.length ? listWords(f.generics, [], "molecules") : null,
    ...extra,
  ].filter(Boolean).join(" · ");
}

// ─────────────────────────────────────────────────────────────────────────────
// An answer's scope
// ─────────────────────────────────────────────────────────────────────────────
/** The unit part of an answer's scope echo: `plant` is "ALL", one code or "HC05,HC06";
 *  `plant_name` is "N hospitals" for several; `his_name` only for one unit. */
export type ScopeUnits = { plant?: string | null; plant_name?: string | null; his_name?: string | null; regions?: string[] | null };

/** Whether an answer's `plant` is exactly one unit (it has a budget, a one-unit layout). */
export const isOneUnit = (plant: string | null | undefined): boolean =>
  !!plant && plant !== "ALL" && !plant.includes(LIST_SEP);

/** The units an answer covers, in words: one unit's HCG (HIS) name, "3 hospitals", the regions
 *  picked, or "All hospitals". */
export function scopeWhere(s: ScopeUnits | null | undefined): string {
  const plant = s?.plant;
  if (plant && isOneUnit(plant)) return s?.his_name || s?.plant_name || plant;
  if (plant && plant !== "ALL") return s?.plant_name || `${plant.split(LIST_SEP).length} hospitals`;
  const r = s?.regions ?? [];
  return r.length ? (r.length <= 2 ? r.join(" + ") : `${r.length} regions`) : "All hospitals";
}
