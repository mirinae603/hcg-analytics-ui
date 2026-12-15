"use client";
// The spend filters, as one slim strip of chips: the dashboards' shared ones (portfolio/
// dashboard/DashboardFilterBar: year and months, region, units, patients, material, payer, payer
// group, MNC group, manufacturer, generic), each read through the open tab's months and rule
// (lib/filterApplicability spendApplies). No formulary status: HCG's spend analysis splits by
// payer (Cash, TPA, GOV), never by status, so /spend/meta offers none. Material offers Onco,
// Non-Onco and Consumables (Scheme and Cash & TPA count consumables). Payer depends on the tab:
// the Scheme views are GOV patients by definition (a locked chip; GOV's payer groups are offered),
// Cash & TPA offers cash and TPA (and TPA's groups), and the Summary shows every section at once,
// each over its own payers (locked to that). Out of formulary, Prices and Generic vs branded are
// HCG's drug-purchase reports: their months are the purchase build's own, Material is drugs only,
// and Patient type, Payer and Payer group are locked chips (a purchase is not linked to a
// patient). Then the Brand filter (./BrandFilter), which is Spend's item pick (so the shared Item
// chip is not drawn here): it narrows every tab with a brand switch to one brand used or bought;
// on the purchase analyses, which compare products, it is a locked chip. Duplicate molecules reads
// patients' bills over every payer, drugs only, with options of its own (/spend/duplicates/meta):
// it compares brands, so it draws the shared Item chip as its item pick (searching the sales) and
// no Brand filter (a brand picked on another tab shows as a locked chip). The strip's right end
// says the whole selection in words or, with a brand picked, what switching that brand would have
// added. The strip opens with where the figures come from (patients' bills or HCG's purchases), so
// the chips a purchase cannot take read as locked for that reason.
import React from "react";
import type { FilterControl } from "@/components/portfolio/ledger/pagebar";
import DashboardFilterBar from "@/components/portfolio/dashboard/DashboardFilterBar";
import { spendApplies } from "@/lib/filterApplicability";
import type { SearchField } from "@/components/portfolio/dashboard/searchApi";
import { SourceChip } from "@/components/hcg/FilterChip";
import { resetFilters } from "@/lib/filterStrip";
import { LAKHS_UNIT } from "@/lib/money";
import { BrandFilter, BrandGain, brandQuery } from "./BrandFilter";
import { DEFAULT_FILTERS, DUPLICATES, isInsight, optionsFor, shownFor, type Filters, type Meta, type PageSection, type Section } from "./api";

// The purchase analyses' brand chip: they compare products and suppliers, not one brand's switch.
const NO_BRAND = { title: "Prices and Generic vs branded compare products and suppliers: the Brand filter applies to Scheme, Cash & TPA and Out of formulary. Pick a product on the Prices tab instead." };
/** The search chips Spend draws: its Brand filter is its item pick. Spend's sections read sales
 *  and purchases, so the chips search both. */
const SPEND_SEARCH: readonly SearchField[] = ["manufacturer", "generic"];
/** Duplicate molecules' search chips: no brand switch there, so the Item chip is its item pick. */
const DUPLICATES_SEARCH: readonly SearchField[] = ["item", "manufacturer", "generic"];
const NO_BRAND_DUPLICATES = "Duplicate molecules compares every brand of a molecule: the Brand filter applies to Scheme, Cash & TPA and Out of formulary. Pick items with the Item chip instead.";

/** What each tab reads, as the strip's data source chip: its words and what a tap says. */
const SALES_SOURCE = { shows: "Sales", why: "Read from patients' bills (HIS IP + OP pharmacy sales), so the Patients and Payer filters apply." };
const PURCHASE_SOURCE = { shows: "Purchases", why: "Read from HCG's purchases (GRN). A purchase is not linked to a patient, so Patients, Payer and Payer group are fixed here." };
const SUMMARY_SOURCE = { shows: "Sales + purchases", why: "Scheme and Cash & TPA are read from patients' bills (HIS IP + OP sales), each over its own payers; out of formulary from HCG's purchases (GRN), which have no patient or payer." };
const sourceOf = (s: PageSection) => (s === "summary" ? SUMMARY_SOURCE : s === "oof" || isInsight(s) ? PURCHASE_SOURCE : SALES_SOURCE);

/** The Brand filter as a locked chip, on a tab it does not apply to. */
const lockedBrand = (title: string, brand: Filters["brand"], idle: string): FilterControl => ({
  key: "brand", label: "Brand", value: "locked", onChange: () => undefined, locked: title,
  options: [{ key: "locked", label: brand ? `${brand.name}: not applied here` : idle }],
});

export default function FilterBar({ meta, filters, onChange, section, plant }: {
  meta: Meta;
  /** The page's filters as picked (each chip shows them as the open tab applies them). */
  filters: Filters;
  onChange: (f: Filters) => void;
  /** The open tab. */
  section: PageSection;
  /** The units as one Plant= value, for the Brand filter's list. */
  plant: string;
}) {
  const options = optionsFor(meta, section);
  const applies = spendApplies(section);
  const set = (patch: Partial<Filters>) => onChange({ ...filters, ...patch });
  // Charts and tables print lakhs: said once, at the strip's end (the page's (i) says the drawers
  // and downloads give exact rupees).
  const common = {
    dashboard: "spend" as const, options, filters, onChange: set, applies, unit: LAKHS_UNIT,
    onReset: () => onChange(resetFilters(filters, DEFAULT_FILTERS)),
    lead: <SourceChip {...sourceOf(section)} />,
  };

  if (isInsight(section)) {
    return <DashboardFilterBar {...common} extra={[lockedBrand(NO_BRAND.title, filters.brand, "Not for this section")]}
      searchChips={SPEND_SEARCH} searchSource="all" />;
  }
  if (section === DUPLICATES) {
    // Drawn only while a brand is picked, so a brand from another tab is never silently dropped.
    return <DashboardFilterBar {...common} extra={filters.brand ? [lockedBrand(NO_BRAND_DUPLICATES, filters.brand, "")] : undefined}
      searchChips={DUPLICATES_SEARCH} searchSource="sales" />;
  }

  // The brands on offer follow every other filter the tab takes.
  const own: Section | null = section === "summary" ? null : section;
  const brandParams = brandQuery(shownFor(meta, section, filters), plant, own);
  return (
    <DashboardFilterBar {...common} searchChips={SPEND_SEARCH} searchSource="all" extraNarrowed={filters.brand ? 1 : 0}
      selection={filters.brand ? <BrandGain brand={filters.brand} params={brandParams} section={own} /> : undefined}>
      <BrandFilter value={filters.brand} params={brandParams} section={own} onChange={(brand) => set({ brand })} />
    </DashboardFilterBar>
  );
}
