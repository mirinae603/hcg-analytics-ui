// Typed access to the /spend/duplicates/* endpoints (backend app/api/duplicates.py): the same
// molecule, strength and form sold under several brands (HCG's new list #2), what each brand
// costs per unit, and an indicative standardisation saving — the group's units bought at its
// cheapest brand's cost per unit (a brand with at least the floor's share of the group's units).
//
// Read from HIS IP + OP sales (patients' bills) joined to the build's like-for-like product of
// each drug (the key the Prices view compares purchases on): drugs only, every payer. The server
// does every sum, ratio and saving; nothing here recomputes a figure. Basis=qty sorts and totals
// by units sold; saving, cost per unit and margin stay in rupees (the answer's notes say so).
//
//   GET /spend/duplicates/meta      — the tab's filter options (the revenue page's, drugs only),
//                                     the cheapest-brand floor and the minimum brands of a group
//   GET /spend/duplicates/overview  — headline, the top groups, the onco / non-onco split, notes
//   GET /spend/duplicates/groups    — {data,total,sums} one row per group (KpiTable)
//   GET /spend/duplicates/brands    — {data,total,sums} one group's brands (Molecule=), with `group`
//   GET /spend/duplicates/units     — {data,total,sums} the group per hospital (Material= one brand)
import { apiFetch } from "@/utils/api";
import { basisParam, type Basis } from "@/context/BasisContext";
import type { Option, RegionOption, UnitOption } from "@/lib/dashboardFilters";
import { cachedFetch, toQuery, useFetched, type LineMeta, type ScopeEcho } from "../../formulary/api";

export const GROUPS_PATH = "/spend/duplicates/groups";
export const BRANDS_PATH = "/spend/duplicates/brands";
export const UNITS_PATH = "/spend/duplicates/units";

/** The tab's filter options: the revenue page's (units with sales, months, regions, payers and
 *  their groups, MNC groups), its two drug segments, the cheapest-brand floor (% of a group's
 *  units) and the brands a group needs. No formulary statuses: Spend takes none. */
export type DuplicatesMeta = LineMeta & {
  months: string[];
  latest: string | null;
  month_labels?: Record<string, string>;
  units?: UnitOption[];
  regions?: RegionOption[];
  types?: string[];
  segments?: Option[];
  mnc_groups?: Option[];
  floor_pct: number;
  min_brands: number;
  notes?: string[];
  built_at?: string | null;
};

export const getDuplicatesMeta = () => apiFetch<DuplicatesMeta>("/spend/duplicates/meta");

/** A group's place in the top list: molecule, strength and form, brands, and the measure. */
export type TopGroup = {
  molecule_key: string; molecule: string; strength: string | null; form: string | null;
  brands: number; cost: number; qty: number; saving_indicative: number;
};

export type DuplicatesOverview = {
  scope: ScopeEcho & { months: string[]; basis?: Basis };
  basis: Basis;
  headline: {
    /** Groups of two or more brands, and every keyed product (one brand or more). */
    groups: number; products: number; brands: number; manufacturers: number;
    cost: number; qty: number; mrp: number; margin: number; margin_pct: number | null;
    saving_indicative: number; saving_pct: number | null;
    /** Drug cost whose description gives no strength or form: not compared. */
    not_compared_cost: number; not_compared_pct: number | null;
  };
  /** The groups with the largest indicative saving (units sold on Basis=qty). */
  top: TopGroup[];
  by_segment: { segment: string; label: string; groups: number; cost: number; qty: number; saving_indicative: number }[];
  floor_pct: number;
  min_brands: number;
  notes: string[];
  data_as_of?: string | null;
};

/** One group of the groups list (and the `group` a drill's answer carries). */
export type GroupRow = {
  molecule_key: string; molecule: string; strength: string | null; form: string | null; kind: string | null;
  segment: string | null; segment_label: string | null; brands: number; manufacturers: number; units: number;
  qty: number; cost: number; mrp: number; margin: number; margin_pct: number | null; cost_per_unit: number | null;
  cheapest_material: string | null; cheapest_desc: string | null; cheapest_manufacturer: string | null;
  cheapest_cost_per_unit: number | null; dearest_cost_per_unit: number | null; spread: number | null;
  saving_indicative: number; saving_pct: number | null; concentration: boolean;
};

/** One brand of a group (the brands drill). */
export type BrandRow = {
  material: string; material_desc: string | null; manufacturer: string | null; units: number;
  qty: number; qty_share_pct: number | null; cost: number; cost_per_unit: number | null;
  mrp: number; margin: number; margin_pct: number | null;
  /** The group's cheapest brand; below the floor: too few units to set the cheapest. */
  cheapest: boolean; below_floor: boolean; saving_indicative: number;
  /** An item, manufacturer or molecule search picks this brand (every brand without a search):
   *  the search picks groups, each shown with all its brands. */
  picked: boolean;
};

/** The search params that pick groups (Item, Manufacturer, Generic): the brands drill then marks
 *  the brands they pick. */
export const SEARCH_PARAMS = ["Item", "Manufacturer", "Generic"] as const;
export const isSearching = (params: Record<string, string>): boolean => SEARCH_PARAMS.some((k) => !!params[k]);

/** The query a duplicates endpoint takes: Plant, the tab's filters and the basis. */
export const duplicatesParams = (plant: string, filterParams: Record<string, string>, basis: Basis): Record<string, string> =>
  ({ Plant: plant, ...filterParams, ...basisParam(basis) });

// Answers are cached per request for the life of the page (moving between tabs does not
// refetch); a failure is dropped so the next visit asks again.
const overviewCache = new Map<string, Promise<DuplicatesOverview>>();
const getOverview = (query: string) => cachedFetch(overviewCache, `/spend/duplicates/overview?${query}`);

/** The overview for `params` (duplicatesParams); the previous answer stays while a new one loads. */
export const useDuplicatesOverview = (params: Record<string, string>) => useFetched(getOverview, toQuery(params));
