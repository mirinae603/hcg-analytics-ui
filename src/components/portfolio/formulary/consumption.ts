// Formulary Compliance — the Consumption and MNC products tabs' answers (backend
// app/api/formulary_consumption.py) and the shapes their cards, bars and tables are drawn from.
//
// Consumption is shown apart from compliance: IP and OP pharmacy sales at cost (or units sold)
// split by HCG's formulary status, consumables as a segment of their own with no status split.
// The server does every sum, so nothing here adds a total that the answer does not send: a
// table's Total row is the answer's headline, a card's figure is the answer's block. The one
// difference worked out here is MNC's "Not on MNC list" per region, which the API documents as
// the region's total less its listed groups (each group being the measure made of it alone).
//
// Pure (no React, relative imports only): the node tests load it.

/** One part of a consumption block: a drug status (formulary, non_formulary, out_of_formulary,
 *  not_in_master) or consumables. Only the parts the answer lists in `columns` are present. */
export type ConsumptionColumn = { key: string; label: string };

/** Amounts on the answer's basis (cost in rupees, or units sold) by column key, with `drugs`
 *  (the drug statuses shown), `total` (drugs + consumables) and `lines`. */
export type ConsumptionBlock = { drugs: number; total: number; lines: number } & Record<string, number>;
/** A block for IP + OP together, and one for each side. */
export type ConsumptionSplit = ConsumptionBlock & { ip: ConsumptionBlock; op: ConsumptionBlock };

export type ConsumptionScope = {
  plant: string | null; plant_name: string | null; his_name: string | null;
  plants?: string[]; regions?: string[]; months: string[]; fy?: string[]; type: string;
  segment: string; segments?: string[]; payer?: string; payers?: string[]; statuses?: string[]; mnc?: string[];
  basis?: "value" | "qty"; not_applied?: { filter: string; why: string }[];
};

export type ConsumptionUnitRow = ConsumptionSplit & {
  plant: string; name: string; his_name: string | null; region: string; selected: boolean; share_pct: number | null;
};
export type ConsumptionRegionRow = ConsumptionSplit & { region: string; units: string[]; share_pct: number | null };
export type ConsumptionPayerRow = ConsumptionSplit & { payer: string; label: string; share_pct: number | null };
export type ConsumptionSegmentRow = ConsumptionSplit & { key: string; label: string };

export type ConsumptionAnswer = {
  scope: ConsumptionScope;
  columns: ConsumptionColumn[];
  headline: ConsumptionSplit;
  by_segment: ConsumptionSegmentRow[];
  by_unit: ConsumptionUnitRow[];
  by_region: ConsumptionRegionRow[];
  by_payer: ConsumptionPayerRow[];
  notes?: string[];
  data_as_of?: string | null;
};

/** The consumables column's key (backend CONSUMABLES_COLUMN): a segment with no status split. */
export const CONSUMABLES = "consumables";
export const SIDES = ["ip", "op"] as const;
export type Side = (typeof SIDES)[number];
export const SIDE_LABEL: Record<Side, string> = { ip: "IP", op: "OP" };

/** One headline figure: a column, or the total, for IP + OP and each side. */
export type HeadlineCard = { key: string; label: string; all: number; ip: number; op: number; total?: boolean };

const amount = (b: ConsumptionBlock | undefined, key: string): number => Number(b?.[key]) || 0;

/** The headline row's cards: each column the answer shows, then the total. */
export function headlineCards(a: Pick<ConsumptionAnswer, "columns" | "headline">): HeadlineCard[] {
  const h = a.headline;
  const card = (key: string, label: string, total = false): HeadlineCard =>
    ({ key, label, all: amount(h, key), ip: amount(h.ip, key), op: amount(h.op, key), ...(total ? { total } : {}) });
  return [...a.columns.map((c) => card(c.key, c.label)), card("total", "Total", true)];
}

/** One numeric column of a consumption table: a part's IP or OP, then the totals. `first` marks
 *  the first sub-column of a heading group (a rule before it). */
export type TableColumn = { key: string; group: string; label: string; get: (r: ConsumptionSplit) => number; first?: boolean; strong?: boolean };

/** For each part an IP and an OP sub-column, then Total IP, Total OP and Total. */
export function tableColumns(columns: readonly ConsumptionColumn[]): TableColumn[] {
  const sides = (key: string, group: string): TableColumn[] => SIDES.map((s, i) => ({
    key: `${key}.${s}`, group, label: SIDE_LABEL[s], get: (r: ConsumptionSplit) => amount(r[s], key), ...(i === 0 ? { first: true } : {}),
  }));
  return [
    ...columns.flatMap((c) => sides(c.key, c.label)),
    ...sides("total", "Total"),
    { key: "total", group: "Total", label: "IP + OP", get: (r) => amount(r, "total"), strong: true },
  ];
}

/** The heading groups over a table's columns, each with how many sub-columns it spans. */
export function columnGroups(cols: readonly TableColumn[]): { group: string; span: number }[] {
  const out: { group: string; span: number }[] = [];
  for (const c of cols) {
    const last = out[out.length - 1];
    if (last && last.group === c.group) last.span += 1; else out.push({ group: c.group, span: 1 });
  }
  return out;
}

/** A segment's bar: its amount per column (consumables only carry their own), and its total. */
export type SegmentBar = { key: string; label: string; values: Record<string, number>; total: number };

export function segmentBars(a: Pick<ConsumptionAnswer, "columns" | "by_segment">): SegmentBar[] {
  return a.by_segment.map((s) => ({
    key: s.key, label: s.label, total: amount(s, "total"),
    values: Object.fromEntries(a.columns.map((c) => [c.key, amount(s, c.key)])),
  }));
}

// ─────────────────────────────────────────────────────────────────────────────
// MNC products
// ─────────────────────────────────────────────────────────────────────────────
/** One of HCG's asks, the sum of its groups: `amount` on the basis, `share_pct` of the total. */
export type MncMeasure = {
  key: string; label: string; groups: string[];
  /** One of the two readings of "Overall MNC Products" HCG is to confirm (backend item_tags
   *  MNC_TO_CONFIRM). */
  to_confirm?: boolean;
  amount: number; ip: number; op: number; lines: number; items: number; share_pct: number | null;
};
/** One of the four disjoint groups (the three on HCG's list, and "Not on MNC list"). */
export type MncGroup = { key: string; label: string; amount: number; ip: number; op: number; lines: number; items: number };
export type MncUnitRow = { plant: string; name: string; his_name: string | null; region: string; selected: boolean; measures: Record<string, number>; total: number };
export type MncRegionRow = { region: string; units: string[]; measures: Record<string, number>; total: number };

export type MncAnswer = {
  scope: ConsumptionScope;
  measures: MncMeasure[];
  groups: MncGroup[];
  total: { amount: number; ip: number; op: number; lines: number };
  by_unit: MncUnitRow[];
  by_region: MncRegionRow[];
  list?: { source_file?: string | null; built_at?: string | null; items?: number | null; by_group?: Record<string, number> | null } | null;
  notes?: string[];
  data_as_of?: string | null;
};

/** HCG has not said whether "Overall MNC Products" includes MNC immunotherapy, so both readings
 *  are served, flagged `to_confirm` by the answer, and each card says the reading is still to be
 *  confirmed. */
export const READING_NOTE = "HCG to confirm which reading";
export const readingNote = (x: Pick<MncMeasure, "to_confirm">): string | null => (x.to_confirm ? READING_NOTE : null);

/** Each group's place among the groups on HCG's list (those a measure counts), in the answer's
 *  order; null for a group no measure counts (Not on MNC list). The tab colours by this place, not
 *  by key, so the colours follow the answer. */
export function listedPlaces(a: Pick<MncAnswer, "measures" | "groups">): Record<string, number | null> {
  const listed = new Set(a.measures.flatMap((m) => m.groups));
  let place = 0;
  return Object.fromEntries(a.groups.map((g) => [g.key, listed.has(g.key) ? place++ : null]));
}

/** The groups to ask the items list for when a measure is opened: its own groups, narrowed to
 *  those the page's MNC filter picks (the measure's figure counts only those); null when the
 *  filter leaves none of them (the measure is 0, and there is nothing to open). */
export function drillGroups(groups: readonly string[], picked: readonly string[]): string[] | null {
  const kept = picked.length ? groups.filter((g) => picked.includes(g)) : [...groups];
  return kept.length ? kept : null;
}

/** A region's amount in each of the four groups: a listed group is the measure made of it alone;
 *  "Not on MNC list" is the region's total less the listed groups (the API's own reading of it). */
export function regionGroups(a: Pick<MncAnswer, "measures" | "groups">, row: Pick<MncRegionRow, "measures" | "total">): Record<string, number> {
  const alone = new Map(a.measures.filter((m) => m.groups.length === 1).map((m) => [m.groups[0], m.key]));
  const out: Record<string, number> = {};
  let listed = 0;
  const rest: string[] = [];
  for (const g of a.groups) {
    const key = alone.get(g.key);
    if (key === undefined) { rest.push(g.key); continue; }
    out[g.key] = Number(row.measures[key]) || 0;
    listed += out[g.key];
  }
  // Exactly one group has no measure of its own (Not on MNC list): it is the rest of the total.
  if (rest.length === 1) out[rest[0]] = Math.max(0, (Number(row.total) || 0) - listed);
  return out;
}
