"use client";
// The consumption pages' "Counts" chip (lib/consumptionScope): internal issue only, billed only or
// both, for the whole page, in the address bar like the material type (hooks/useMaterialType).
import { useCallback } from "react";
import type { SingleControl } from "@/components/portfolio/ledger/pagebar";
import { useLocationSearch } from "@/hooks/useLocationSearch";
import { DEFAULT_SCOPE, SCOPE_OPTIONS, scopeFromSearch, scopeLabel, withScope, type CountScope } from "@/lib/consumptionScope";
import { replaceUrl } from "@/lib/urlState";

export type ConsumptionScope = {
  scope: CountScope;
  /** For a request: { Scope }. */
  params: Record<string, string>;
  control: SingleControl;
  /** The selection in words, when narrowed: ["Billed only"]. */
  words: string[];
  reset: () => void;
};

export function useConsumptionScope(): ConsumptionScope {
  const scope = scopeFromSearch(useLocationSearch());
  const set = useCallback((s: string) => replaceUrl(withScope(window.location.href, s as CountScope)), []);
  const reset = useCallback(() => set(DEFAULT_SCOPE), [set]);
  const narrowed = scope !== DEFAULT_SCOPE;
  const control: SingleControl = {
    key: "counts", label: "Counts", value: scope, options: [...SCOPE_OPTIONS], onChange: set, narrowed, onClear: reset,
  };
  return { scope, params: { Scope: scope }, control, words: narrowed ? [scopeLabel(scope)] : [], reset };
}
