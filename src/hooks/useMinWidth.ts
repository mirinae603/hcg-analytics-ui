"use client";
// Whether the viewport matches a media query, for a component that renders one of two layouts
// (the phone's filter sheet or the desktop's chip row) rather than mounting both and hiding one.
// The static pages are rendered as a desktop; a phone switches on its first paint.
import { useCallback, useSyncExternalStore } from "react";

/** The one-screen size of a `fitShort` page (Home): globals.css's `fit:` variant there, at least
 *  1280px wide and 600px tall. A component that lays itself out in JS on such a page (Home's cards
 *  folding their sub-screens) asks with this, so it agrees with the CSS. */
export const FIT_SHORT_MEDIA = "(min-width: 1280px) and (min-height: 600px)";

export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback((onChange: () => void) => {
    const mq = window.matchMedia(query);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [query]);
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => true);
}

export function useMinWidth(px: number): boolean {
  return useMediaQuery(`(min-width: ${px}px)`);
}
