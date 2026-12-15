"use client";
// The filter strip of a page on LandingShell or KpiShell: the hospital chip first (bound to
// RegionContext), then the page's own chips (a period where every panel's endpoint takes it, a
// category where every panel honours it), the selection in words led by the hospital (below 1024px,
// where the chips are behind a button) and the unit the figures are in. A
// control appears only where the figures move when it changes, so a page whose figures the hospital
// does not change passes `hospital={false}` and gets no chip.
import React from "react";
import { FilterStrip, type FilterControl } from "@/components/portfolio/ledger/pagebar";
import { useRegion } from "@/context/RegionContext";
import { hospitalWords, useStripHospital } from "./HospitalChip";

/** A shell page's own filters. */
export type ScopeFilters = {
  /** The primary chips, after the hospital. */
  controls?: FilterControl[];
  /** The rest, under "More filters · n set". */
  more?: FilterControl[];
  /** Puts the page's filters back to their defaults; Reset shows once one is narrowed. */
  onReset?: () => void;
  /** The selection in words after the hospital: ["Aug-26"]. */
  words?: string[];
  /** The unit the figures are in, at the strip's right end: "₹ in lakhs". */
  unit?: string;
  /** How the figures are counted (Value ↔ Quantity), after the chips. */
  trail?: React.ReactNode;
};

export default function ScopeStrip({ hospital = true, filters = {} }: { hospital?: boolean; filters?: ScopeFilters }) {
  const { selectedRegion } = useRegion();
  const lead = useStripHospital(hospital);
  const words = [hospital ? hospitalWords(selectedRegion) : null, ...(filters.words ?? [])].filter(Boolean).join(" · ");
  return (
    <FilterStrip lead={lead} controls={filters.controls ?? []} more={filters.more} onReset={filters.onReset}
      trail={filters.trail} selection={words} unit={filters.unit} />
  );
}
