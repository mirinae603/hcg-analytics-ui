// The search filters' options (backend app/api/item_search.py, GET /search/options): items by code
// or name, manufacturers and generics (molecules), searched on the server — there are thousands of
// items, too many to send as a list — best match first, then by spend, so an empty search opens on
// the biggest. `Keys=` asks for exactly the keys given (the names of picks a link brought); keys
// the catalog does not hold are left out. Answers are cached per request for the life of the page.
import { cachedFetch, toQuery } from "@/components/portfolio/formulary/api";
import { LIST_SEP_OF, SEARCH_MAX_PICKS, type SearchKey } from "@/lib/dashboardFilters";
import { SEARCH_LIMIT } from "@/components/common/searchSelect";
import type { MultiOption } from "@/components/common/multiSelect";

/** The catalog's field per search filter, as /search/options names it. */
export type SearchField = "item" | "manufacturer" | "generic";
/** Which tables a page's items come from: sales (Formulary, Revenue), purchases, or both (Spend,
 *  whose sections read both). */
export type SearchSource = "sales" | "purchase" | "all";

/** Each search filter: its filter key, the catalog field, its query param (as the endpoints and
 *  /export/meta's `params` name it), and the chip's words (`one`: the noun for one pick). */
export const SEARCH_FILTERS: { key: SearchKey; field: SearchField; param: string; label: string; allLabel: string; noun: string; one: string }[] = [
  { key: "items", field: "item", param: "Item", label: "Item", allLabel: "All items", noun: "items", one: "item" },
  { key: "manufacturers", field: "manufacturer", param: "Manufacturer", label: "Manufacturer", allLabel: "All", noun: "manufacturers", one: "manufacturer" },
  { key: "generics", field: "generic", param: "Generic", label: "Generic", allLabel: "All", noun: "molecules", one: "molecule" },
];

/** A search chip's props for `value`, without its onChange: the strip's chips and the Exports
 *  page's share them. */
export function searchChipProps(field: SearchField, value: string[], source: SearchSource) {
  const f = SEARCH_FILTERS.find((x) => x.field === field)!;
  return {
    label: f.label, allLabel: f.allLabel, noun: f.noun, one: f.one, value, maxPicks: SEARCH_MAX_PICKS, labels: SEARCH_LABELS[field],
    search: (q: string) => searchOptions(field, q, source),
    resolve: (keys: string[]) => resolveOptions(field, keys),
  };
}

type Answer = { field: SearchField; source: SearchSource; q: string; total: number; limit: number; options: MultiOption[] };

const cache = new Map<string, Promise<Answer>>();
const ask = (params: Record<string, string>) => cachedFetch(cache, `/search/options?${toQuery(params)}`).then((a) => a.options);

/** The options matching `q` (the top by spend for a short or empty `q`). */
export const searchOptions = (field: SearchField, q: string, source: SearchSource): Promise<MultiOption[]> =>
  ask({ Field: field, q: q.trim(), Source: source, limit: String(SEARCH_LIMIT) });

/** The options of exactly `keys`, in their order, over every source: the endpoints check a pick
 *  against the whole catalog, so a key left out here is one a request would refuse. */
export function resolveOptions(field: SearchField, keys: readonly string[]): Promise<MultiOption[]> {
  const key = SEARCH_FILTERS.find((f) => f.field === field)!.key;
  return ask({ Field: field, Keys: keys.join(LIST_SEP_OF[key]), Source: "all", limit: String(Math.max(keys.length, 1)) });
}

/** The names seen so far, per field: kept for the page's life so a chip names its picks at once. */
export const SEARCH_LABELS: Record<SearchField, Map<string, MultiOption>> = { item: new Map(), manufacturer: new Map(), generic: new Map() };
