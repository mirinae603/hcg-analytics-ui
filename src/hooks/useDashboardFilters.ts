"use client";
// The state of a dashboard's shared filters (lib/dashboardFilters), the part the three dashboards
// (Formulary Compliance, Spend Analysis, IP & OP Revenue) do alike:
//   - a link's filters (?unit=&region=&fy=&month=&type=&segment=&payer=&status=&mnc=) are taken
//     when the page opens and when a link to the same page is followed (`takeLink`); a link
//     without a filter leaves the page's own as it is;
//   - on first open, a page whose link names no unit starts on the header's hospital when one is
//     picked there (the Executive overview and Inventory pages set it), once: after that the page's
//     own Unit filter is the only one (the header picker is hidden on the dashboards);
//   - a hospital row clicked on a card adds that unit to the Unit filter or takes it out
//     (`units`, for DashboardUnitsProvider).
// Writing the filters back into the address bar is the page's, beside its own tab parameters.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRegion } from "@/context/RegionContext";
import type { DashboardUnits } from "@/context/DashboardUnitsContext";
import { plantParam } from "@/components/portfolio/formulary/api";
import { readFilters, type DashboardFilters } from "@/lib/dashboardFilters";

export function useDashboardFilters<F extends DashboardFilters>(initial: F) {
  const [filters, setState] = useState<F>(initial);
  const { selectedRegion } = useRegion();
  // Whether the header's hospital may still seed the Unit filter: until the user or a link sets
  // the units. The header restores its pick from storage just after the page mounts, so this
  // waits for it rather than reading it once.
  const seedable = useRef(true);

  useEffect(() => {
    const plant = plantParam(selectedRegion);
    if (!seedable.current || plant === "ALL") return;
    seedable.current = false;
    setState((f) => ({ ...f, units: [plant] }));
  }, [selectedRegion]);

  /** The user's change: the page's filters from now on. */
  const setFilters = useCallback((f: F | ((prev: F) => F)) => {
    seedable.current = false;
    setState(f);
  }, []);

  /** The filters a link (a location's "?…") carries, over the page's own. */
  const takeLink = useCallback((search: string) => {
    const sel = readFilters(search);
    if (sel.units) seedable.current = false;
    if (Object.keys(sel).length) setState((f) => ({ ...f, ...sel }));
  }, []);

  const units: DashboardUnits = useMemo(() => ({
    toggle: (plant: string) => setFilters((f) => ({
      ...f, units: f.units.includes(plant) ? f.units.filter((u) => u !== plant) : [...f.units, plant],
    })),
  }), [setFilters]);

  return { filters, setFilters, takeLink, units };
}
