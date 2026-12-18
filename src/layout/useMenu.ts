"use client";
// The menu for the viewer on screen: sidebarNav's buildMenu with whether they are an admin and the
// older revenue page's months (from the server's windows). The menu, the header's trail and
// Home all read it, so the three never disagree about what a screen is called or where it
// sits.
import { useMemo } from "react";
import { useAuth } from "@/hooks/useAuth";
import { SUB_PAGE_NAMES } from "@/lib/appName";
import { monthLabel, useWindows, windowLabel, type Window } from "@/lib/useWindows";
import { buildMenu, type NavGroup } from "./sidebarNav";

/** "Revenue history (Dec–May)": the older revenue page's months, from its window; the name alone
 *  while the window loads or when it is not built, rather than a guessed month. */
export function revenueHistoryName(w: Window | null | undefined): string {
  const name = SUB_PAGE_NAMES.revenueHistory;
  if (!w) return name;
  const mon = (ym: string) => monthLabel(ym).split(" ")[0];
  const a = mon(w.from), b = mon(w.to);
  return `${name} (${a === b ? a : `${a}–${b}`})`;
}

/** The whole menu for this viewer, and whether they are an admin. */
export function useMenu(): { menu: NavGroup[]; isAdmin: boolean } {
  const { isAdmin } = useAuth();
  const legacySales = useWindows()?.windows.legacy_sales;
  const menu = useMemo(() => buildMenu({
    isAdmin, revenueHistoryName: revenueHistoryName(legacySales), revenueHistoryWindow: legacySales ? windowLabel(legacySales) : undefined,
  }), [isAdmin, legacySales]);
  return { menu, isAdmin };
}
