"use client";
// One item of the forecast catalogue (the static /forecastMappings/<hospital>_forecast_material_
// catalogue.json the forecast build writes per hospital), picked by typing its name or code: a
// combobox (headless UI: arrow keys, Enter, Escape, announced options) that lists the first 40
// matches. The forecast pages' item cards (ItemForecast, Replenishment's item check) share it.
import React, { useMemo, useState } from "react";
import { Combobox, ComboboxInput, ComboboxOption, ComboboxOptions, Label } from "@headlessui/react";
import { TbSearch } from "react-icons/tb";
import { useFetchState, type FetchState } from "@/hooks/useFetchState";
import { matching } from "@/lib/listSearch";

export type CatalogueItem = { Material: string; "Material Description": string };

/** The options a list shows at once. */
const SHOWN = 40;

/** The hospital's forecast catalogue (served with the app, not by the API). */
export function useCatalogue(plant: string): FetchState<CatalogueItem[]> {
  return useFetchState<CatalogueItem[]>(`/forecastMappings/${plant}_forecast_material_catalogue.json`);
}

/** The first matches of `q` in the catalogue, by name or code. */
const catalogueMatches = (items: CatalogueItem[], q: string) => matching(items, q, (c) => `${c["Material Description"] ?? ""} ${c.Material}`).slice(0, SHOWN);

export default function ItemPicker({ items, value, onChange, label }: {
  items: CatalogueItem[];
  value: CatalogueItem | null;
  onChange: (item: CatalogueItem) => void;
  /** What the box asks: "Item to forecast". */
  label: string;
}) {
  const [q, setQ] = useState("");
  const shown = useMemo(() => catalogueMatches(items, q), [items, q]);
  return (
    <Combobox value={value} onChange={(c: CatalogueItem | null) => { if (c) onChange(c); }} onClose={() => setQ("")} by="Material">
      <div className="relative w-full sm:w-[320px]">
        <Label className="text-meta text-sub">{label}</Label>
        <div className="relative mt-1">
          <TbSearch size={15} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sub" />
          <ComboboxInput displayValue={(c: CatalogueItem | null) => c?.["Material Description"] ?? ""} onChange={(e) => setQ(e.target.value)}
            placeholder="Item name or code" autoComplete="off"
            className="h-9 w-full rounded-control border border-field-edge bg-surface pl-9 pr-3 text-body-sm text-ink placeholder:text-placeholder focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" />
        </div>
        <ComboboxOptions anchor="bottom start"
          className="z-50 mt-1 max-h-64 w-[var(--input-width)] overflow-auto rounded-control border border-rule bg-surface py-1 shadow-overlay empty:invisible">
          {shown.length ? shown.map((c) => (
            <ComboboxOption key={c.Material} value={c}
              className="cursor-pointer px-3 py-2 data-[focus]:bg-surface-tint data-[selected]:font-semibold">
              <span className="block truncate text-body-sm text-ink">{c["Material Description"]}</span>
              <span className="block text-meta text-sub tnum">{c.Material}</span>
            </ComboboxOption>
          )) : <div className="px-3 py-2 text-body-sm text-sub">No item found.</div>}
        </ComboboxOptions>
      </div>
    </Combobox>
  );
}
