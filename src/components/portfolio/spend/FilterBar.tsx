"use client";
// The spend filters, as one slim strip of chips: the dashboards' shared ones (portfolio/
// dashboard/DashboardFilterBar: year and months, region, units, patients, material, payer,
// formulary status, MNC group), each read through the open tab's months and rule
// (lib/filterApplicability spendApplies). Payer depends on the tab: the Scheme views are GOV
// patients by definition (a locked chip), Cash & TPA offers cash and TPA, and the Summary shows
// every section at once, each over its own payers (locked to that). Out of formulary, Prices and
// Generic vs branded are purchases: their months are the purchase build's own, Material is drugs
// only (the purchase scope), and Patient type and Payer are locked chips (a purchase is not linked
// to a patient); out of formulary's Status is out of formulary by definition. Then the Brand
// filter (./BrandFilter), which narrows every tab with a brand switch to one brand used or
// bought; on the purchase analyses, which compare products, it is a locked chip. The strip's right
// end says the whole selection in words or, with a brand picked, what switching that brand would
// have added.
import React from "react";
import type { FilterControl } from "@/components/portfolio/ledger/pagebar";
import DashboardFilterBar from "@/components/portfolio/dashboard/DashboardFilterBar";
import { spendApplies } from "@/lib/filterApplicability";
import { BrandFilter, BrandGain, brandQuery } from "./BrandFilter";
import { isInsight, optionsFor, shownFor, type Filters, type Meta, type PageSection, type Section } from "./api";

// The purchase analyses' brand chip: they compare products and suppliers, not one brand's switch.
const NO_BRAND = { title: "Prices and Generic vs branded compare products and suppliers: the Brand filter applies to Scheme, Cash & TPA and Out of formulary. Pick a product on the Prices tab instead." };

export default function FilterBar({ meta, filters, onChange, section, plant, inLakhs }: {
  meta: Meta;
  /** The page's filters as picked (each chip shows them as the open tab applies them). */
  filters: Filters;
  onChange: (f: Filters) => void;
  /** The open tab. */
  section: PageSection;
  /** The units as one Plant= value, for the Brand filter's list. */
  plant: string;
  /** The tab draws charts, whose faces print lakhs (their drawers exact rupees), not a table. */
  inLakhs: boolean;
}) {
  const options = optionsFor(meta, section);
  const applies = spendApplies(section);
  const set = (patch: Partial<Filters>) => onChange({ ...filters, ...patch });
  const tail = [inLakhs ? "₹ in lakhs, exact rupees in details" : null];

  if (isInsight(section)) {
    const brandChip: FilterControl = {
      key: "brand", label: "Brand", value: "locked", onChange: () => undefined, locked: NO_BRAND.title,
      options: [{ key: "locked", label: filters.brand ? `${filters.brand.name}: not applied here` : "Not for this section" }],
    };
    return <DashboardFilterBar options={options} filters={filters} onChange={set} applies={applies} extra={[brandChip]} tail={tail} />;
  }

  // The brands on offer follow every other filter the tab takes.
  const own: Section | null = section === "summary" ? null : section;
  const brandParams = brandQuery(shownFor(meta, section, filters), plant, own);
  return (
    <DashboardFilterBar options={options} filters={filters} onChange={set} applies={applies} tail={tail}
      selection={filters.brand ? <BrandGain brand={filters.brand} params={brandParams} section={own} /> : undefined}>
      <BrandFilter value={filters.brand} params={brandParams} section={own} onChange={(brand) => set({ brand })} />
    </DashboardFilterBar>
  );
}
