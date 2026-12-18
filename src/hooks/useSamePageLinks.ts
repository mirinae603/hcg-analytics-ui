"use client";
// A dashboard follows links to itself while it is open: the menu's tab entries (?view=items), a
// drill link carrying a month. Next keeps the page mounted for a query-only change, so nothing else
// would tell it. Back and forward arrive as popstate. `onSearch` gets the query the page should now
// show; it reads it the way it reads its own address when it opens.
import { useEffect, useRef } from "react";

export function useSamePageLinks(onSearch: (search: string) => void): void {
  // The latest handler, so the listeners are set up once and still call the page's current one.
  const handler = useRef(onSearch);
  handler.current = onSearch;
  useEffect(() => {
    const here = () => window.location.pathname.replace(/\/+$/, "");
    const onPop = () => handler.current(window.location.search);
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || (a.target && a.target !== "_self") || a.origin !== window.location.origin) return;
      if (a.pathname.replace(/\/+$/, "") !== here()) return;
      handler.current(a.search);
    };
    window.addEventListener("popstate", onPop);
    document.addEventListener("click", onClick);
    return () => { window.removeEventListener("popstate", onPop); document.removeEventListener("click", onClick); };
  }, []);
}
