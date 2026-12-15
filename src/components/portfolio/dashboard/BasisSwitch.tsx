"use client";
// Value ↔ Quantity in a dashboard's filter strip (DESIGN.md "Filter strip and chips"): HCG asked for
// "one side quantity, one side value; click value and the whole dashboard changes to value". The
// choice lives in BasisContext (it carries from page to page and survives a reload); this is its
// control, which each page that reads the basis puts at the end of its strip (Formulary
// compliance, Spend analysis, IP & OP Revenue, the Executive overview), beside the filters it is
// read with. A view choice, not a filter: Reset leaves it, and on a phone it stays beside the
// Filters button.
//
// The app's segmented control, so a keyboard and a screen reader work it as a radio group; what
// Quantity counts is the group's description and, for everyone, the (i) beside it.
import React, { useId } from "react";
import { BASIS_OPTIONS, useBasis } from "@/context/BasisContext";
import { PAGE_NAMES } from "@/lib/appName";
import Segmented from "@/components/hcg/Segmented";
import { InfoPopover } from "@/components/hcg/InfoPopover";

/** The pages that read the switch, each with how it answers Quantity: the Executive overview,
 *  Formulary compliance and IP & OP Revenue count units sold where they can ('units'); Spend
 *  analysis is rupees only and says so in its page bar when Quantity is on ('rupees'). Add a page
 *  here when it puts the switch in its strip: the note below names it from this list. */
const BASIS_PAGE_LIST: readonly { name: string; answers: "units" | "rupees" }[] = [
  { name: "the Executive overview", answers: "units" },
  { name: "Formulary", answers: "units" },
  { name: PAGE_NAMES.revenue, answers: "units" },
  { name: "Spend", answers: "rupees" },
];

/** "a", "a and b", "a, b and c". */
const inWords = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
const named = (answers: "units" | "rupees") => inWords(BASIS_PAGE_LIST.filter((p) => p.answers === answers).map((p) => p.name));

/** What the switch changes, in plain words: which pages it turns to units sold, which stay in
 *  rupees, and what quantity counts. "Quantity", never "Units": HCG calls its hospitals units. */
export const BASIS_NOTE = [
  `Quantity turns ${named("units")} to units sold where they can.`,
  named("rupees") ? `${named("rupees")} stays in rupees.` : "",
  "Quantity adds tablets, vials and bottles together; money measures stay in rupees.",
  "Other pages have no quantity view yet.",
].filter(Boolean).join(" ");

export default function BasisSwitch() {
  const { basis, setBasis } = useBasis();
  const noteId = useId();
  return (
    <span className="inline-flex flex-shrink-0 items-center gap-0.5">
      <Segmented label="Show figures as" describedBy={noteId} value={basis} options={BASIS_OPTIONS} onChange={setBasis} />
      <span id={noteId} className="sr-only">{BASIS_NOTE}</span>
      <InfoPopover topic="Value and Quantity">{BASIS_NOTE}</InfoPopover>
    </span>
  );
}
