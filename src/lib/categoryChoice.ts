// Material types (GET /meta/categories: Onco drugs, Drugs, Consumables…) as a filter: which ones a
// page or a card offers for the figures it is built on, and the type in the address bar. The
// category control (components/common/CardCategoryFilter) and the pages' "Material type" chip
// (hooks/useMaterialType) both read these rules, so the two can never offer different lists.
//
// Pure (no React, relative imports only): tests/dashboard/kpiPages loads it.

/** What a page's or a card's figures are made of. Only used to say why a type is empty, and to
 *  drop a type that holds exactly nothing of it. */
export type CardDomain = "stock" | "consumption" | "billing" | "reorder" | "procurement";

export type CategoryCoverage = {
  stock_value?: number;
  consumption_cost?: number;
  billed_revenue?: number;
  reorder_lines?: number;
  has_stock?: boolean;
  has_consumption?: boolean;
  has_billing?: boolean;
  has_reorder?: boolean;
  note?: string | null;
};

export type CategoryOption = {
  key: string;
  name: string;
  value: number;
  skus: number;
  share_pct: number;
  coverage?: CategoryCoverage;
};

/** The JUDGEMENT per domain ("is there meaningfully any?"): a type that has next to none is still
 *  offered, flagged "no data", because the emptiness is itself the finding (Onco drugs hold almost
 *  no internal consumption: they are dispensed through billing). Procurement has no verdict: the
 *  coverage block describes stock, consumption, billing and reorders, not what a hospital buys. */
export const HAS_KEY: Partial<Record<CardDomain, keyof CategoryCoverage>> = {
  stock: "has_stock",
  consumption: "has_consumption",
  billing: "has_billing",
  reorder: "has_reorder",
};

/** The MEASURED amount per domain ("is it exactly zero?"): Unclassified holds ₹0.00 of stock, so a
 *  stock page never offers it; on reorders it holds most lines and is offered. Procurement measures
 *  its own share (PO spend), never `coverage`. */
export const VALUE_KEY: Partial<Record<CardDomain, keyof CategoryCoverage>> = {
  stock: "stock_value",
  consumption: "consumption_cost",
  billing: "billed_revenue",
  reorder: "reorder_lines",
};

/** The address-bar parameter a page keeps its material type in. */
export const TYPE_PARAM = "type";

/** The choice that filters nothing. */
export const ALL_TYPES = { key: "", label: "All types" } as const;

/** The types a page or card built on `domain` offers: "All" (the backend's whole-portfolio row)
 *  aside, and a type whose `measured` amount is exactly zero dropped, since picking it could only
 *  draw a blank. `measured` defaults to the domain's coverage amount; procurement passes its PO
 *  spend shares when it has them (with none, nothing is dropped). */
export function offeredTypes(options: readonly CategoryOption[], domain: CardDomain,
  measured: (o: CategoryOption) => number | undefined = (o) => {
    const k = VALUE_KEY[domain];
    return k ? (o.coverage?.[k] as number | undefined) : undefined;
  }): CategoryOption[] {
  return options.filter((o) => {
    if (o.key === "All") return false;
    const v = measured(o);
    return !(typeof v === "number" && v === 0);
  });
}

/** Whether `o` holds no data at all in `domain` (still offered; flagged). */
export function typeHasNoData(o: CategoryOption | null | undefined, domain: CardDomain): boolean {
  const k = HAS_KEY[domain];
  return !!(o?.coverage && k && o.coverage[k] === false);
}

/** The chip's options: All types first, then each offered type, "no data" said in its label. */
export function typeChoices(options: readonly CategoryOption[], domain: CardDomain): { key: string; label: string }[] {
  return [
    { ...ALL_TYPES },
    ...offeredTypes(options, domain).map((o) => ({ key: o.key, label: typeHasNoData(o, domain) ? `${o.name} (no data)` : o.name })),
  ];
}

/** The material type in an address-bar query ("" for all), kept only when it is one on offer
 *  (a link with a type this page does not offer shows every type). */
export function typeFromSearch(search: string, offered?: readonly { key: string }[]): string {
  const v = new URLSearchParams(search).get(TYPE_PARAM) ?? "";
  if (!v) return "";
  return !offered || offered.some((o) => o.key === v) ? v : "";
}

/** `href` with the material type set (or removed for all). */
export function withType(href: string, type: string): URL {
  const url = new URL(href);
  if (type) url.searchParams.set(TYPE_PARAM, type);
  else url.searchParams.delete(TYPE_PARAM);
  return url;
}
