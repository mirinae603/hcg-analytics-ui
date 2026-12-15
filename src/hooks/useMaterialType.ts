"use client";
// A page's "Material type" chip (DESIGN.md "Filter strip and chips"): the strip's choice of one
// material type (GET /meta/categories), for a page whose every figure and table moves with it, so
// the control sits in the strip instead of on each card. The type lives in the address bar
// (?type=Onco Drugs), so a narrowed view can be shared; "" is every type.
import { useCallback, useMemo } from "react";
import { useCategoryOptions } from "@/components/common/CardCategoryFilter";
import type { SingleControl } from "@/components/portfolio/ledger/pagebar";
import { useLocationSearch } from "@/hooks/useLocationSearch";
import { typeChoices, typeFromSearch, withType, type CardDomain } from "@/lib/categoryChoice";
import { replaceUrl } from "@/lib/urlState";

export type MaterialType = {
  /** "" for every type. Put it in the fetch's parameters. */
  type: string;
  /** For a request: { Category } when a type is chosen, else nothing. */
  params: Record<string, string>;
  /** The strip's chip. */
  control: SingleControl;
  /** The selection in words, for the strip's words line: ["Onco Drugs"] or []. */
  words: string[];
  /** Back to every type (the strip's Reset). */
  reset: () => void;
};

export function useMaterialType(domain: CardDomain): MaterialType {
  const search = useLocationSearch();
  const { options, status } = useCategoryOptions();
  const choices = useMemo(() => typeChoices(options, domain), [options, domain]);
  // A type from a link is kept while the list loads, and dropped if this page does not offer it.
  const type = typeFromSearch(search, status === "ready" ? choices : undefined);
  const set = useCallback((t: string) => replaceUrl(withType(window.location.href, t)), []);
  const reset = useCallback(() => set(""), [set]);

  const control: SingleControl = {
    key: "type",
    label: "Type",
    value: type,
    // While the list loads (or if it failed) the chip offers only what it shows.
    options: choices.length > 1 ? choices : [{ key: type, label: type || choices[0].label }],
    onChange: set,
    narrowed: type !== "",
    onClear: reset,
  };
  return { type, params: type ? { Category: type } : {}, control, words: type ? [type] : [], reset };
}
