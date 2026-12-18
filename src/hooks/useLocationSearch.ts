"use client";
// The address bar's query ("?view=items"), kept current: usePathname follows the route, but the
// dashboards change their tab and filters in the query alone, with replaceState (lib/urlState
// replaceUrl announces it) or by a same-page link (back/forward arrive as popstate). Read through
// useSyncExternalStore, so it is "" on the server and while hydrating, then the real query.
import { useSyncExternalStore } from "react";
import { LOCATION_EVENT } from "@/lib/urlState";

function subscribe(onChange: () => void): () => void {
  window.addEventListener("popstate", onChange);
  window.addEventListener(LOCATION_EVENT, onChange);
  return () => {
    window.removeEventListener("popstate", onChange);
    window.removeEventListener(LOCATION_EVENT, onChange);
  };
}

export function useLocationSearch(): string {
  return useSyncExternalStore(subscribe, () => window.location.search, () => "");
}
