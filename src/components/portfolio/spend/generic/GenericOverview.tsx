"use client";
// Spend Analysis — the Generic vs branded overview tab, on HCG's purchases (GRN).
//
// Branded = made by the company that invented the medicine (an originator); everything else is
// generic. The app's own definition, so every tile is marked Estimated and
// one tile says it in plain words. Two questions run the page: what branded costs (what branded
// purchases cost above the usual cheapest generic of the same product) and where each class sits in
// the formulary (the Item Master's flag, for the months that have one).
//
// One screen of charts (OneScreenGrid, 12 columns × 3 rows on a desktop, on the 4/8 rhythm):
//   r1  generic vs branded bought, and the cost of branded | generic and branded by month |
//       each class by formulary flag
//   r2  the branded products a generic undercut (wide: brand and generic on a row) | every
//       hospital ranked (rows 2–3)
//   r3  onco vs non-onco | the cost of branded by month
// Every panel opens its drawer, where the exact rupees and the method live. The tiles are in this
// folder. Below the fit size the same panels stack in DOM order.
import { ErrorState } from "@/components/hcg/Notice";
import React from "react";
import { OneScreenGrid, type Place } from "@/components/portfolio/ledger/onescreen";
import { insightParams, useOverview, type Filters, type GenericOverview as Data, type Meta } from "../api";
import { WORDS, makeCtx } from "./context";
import { HeadlineTile } from "./HeadlineTile";
import { MonthTile, ExtraTile } from "./MonthTile";
import { ComplianceTile } from "./ComplianceTile";
import { TopBrandedTile } from "./TopBrandedTile";
import { HospitalsTile } from "./HospitalsTile";
import { SegmentTile } from "./SegmentTile";

/** The ranking of every hospital asks for room when the page stacks, so all of them show. */
const RANKING_MIN_H = 520;

const PLACES = {
  headline: { col: 1, span: 4, row: 1 },
  months: { col: 5, span: 4, row: 1 },
  compliance: { col: 9, span: 4, row: 1 },
  top: { col: 1, span: 8, row: 2 },
  hospitals: { col: 9, span: 4, row: 2, rows: 2, minH: RANKING_MIN_H },
  segment: { col: 1, span: 4, row: 3 },
  extra: { col: 5, span: 4, row: 3 },
} satisfies Record<string, Place>;
const SKELETON: Place[] = Object.values(PLACES);

/** The panels' places until the first answer arrives. */
export function GenericOverviewSkeleton() {
  return <OneScreenGrid ariaLabel={`${WORDS.title}, loading`} loading skeleton={SKELETON}>{null}</OneScreenGrid>;
}

export default function GenericOverview({ meta, filters, plant }: {
  meta: Meta;
  /** The page's filters as this section applies them (insightFilters: its own months). */
  filters: Filters;
  plant: string;
}) {
  const params = insightParams(filters);
  const { data, error, loading, retry } = useOverview<Data>({ Plant: plant, ...params }, "generic");
  if (error) return <ErrorState what="generic vs branded" status={error.status} message={error.message} onRetry={retry} />;
  if (!data) return <GenericOverviewSkeleton />;

  const c = makeCtx(data, meta, filters, params);
  // DOM order is the order the panels stack in below a desktop size: the figure, its months, the formulary split, the products, then the rankings and splits.
  return (
    <OneScreenGrid ariaLabel={`${WORDS.title}, ${c.context}`} stale={loading} skeleton={SKELETON}>
      <HeadlineTile c={c} place={PLACES.headline} />
      <MonthTile c={c} place={PLACES.months} />
      <ComplianceTile c={c} place={PLACES.compliance} />
      <TopBrandedTile c={c} place={PLACES.top} />
      <ExtraTile c={c} place={PLACES.extra} />
      <HospitalsTile c={c} place={PLACES.hospitals} />
      <SegmentTile c={c} place={PLACES.segment} />
    </OneScreenGrid>
  );
}
