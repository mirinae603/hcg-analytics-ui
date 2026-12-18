"use client";
// The hospital picker as a chip of the page's own filter strip (DESIGN.md "Filter strip and chips":
// on the Other analytics pages the hospital is chosen in the strip, beside the filters it scopes).
// It is the header's picker (header/RegionFilter, bound to RegionContext), placed in the strip's
// lead; while a strip holds it the header leaves its own copy out (lib/hospitalPicker). The claim
// is the strip's, not the chip's: on a phone the chip lives in the filter sheet, which mounts only
// while open, and the header must not take the picker back meanwhile. A page the hospital does not
// change claims the picker without drawing it, so none is offered there (Admin).
import React, { useEffect, useLayoutEffect } from "react";
import RegionFilter from "@/components/header/RegionFilter";
import { displayRegion, type Region } from "@/context/RegionContext";
import { claimHospitalPicker } from "@/lib/hospitalPicker";

// Before paint in the browser, so the header never shows its picker for a frame beside the strip's;
// a plain effect while the static export renders on the server, where neither runs.
const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Holds the hospital picker off the header while the calling page is on screen (`on`). */
export function useHospitalPickerClaim(on = true) {
  useBeforePaint(() => (on ? claimHospitalPicker() : undefined), [on]);
}

/** The hospital chip for a FilterStrip's `lead`, claimed for the strip while it is mounted; nothing
 *  (and no claim) when `on` is false. */
export function useStripHospital(on = true): React.ReactNode {
  useHospitalPickerClaim(on);
  return on ? <RegionFilter /> : undefined;
}

/** The hospital in the strip's words: "All hospitals", or its name. All hospitals is the code ALL,
 *  or the sentinel name with no code (RegionContext defaultRegion), as the pages' Plant= reads it. */
export function hospitalWords(region: Pick<Region, "name" | "code">): string {
  const v = region.code || region.name;
  return !v || v === "ALL" || v === "All Plants" ? "All hospitals" : displayRegion(region.name);
}
