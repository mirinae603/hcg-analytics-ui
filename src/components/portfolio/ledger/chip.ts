// The filter chip's look, shared by the strip's single-choice chips (pagebar FilterStrip) and the
// searchable multi-select (common/MultiSelectFilterWithSearch): a white pill with a hairline, and
// for a filter the open tab does not apply the locked one, a dashed pill on the ledger tint that
// cannot be changed. FilterStrip's style block draws the hover and the focus ring of every chip.
import type { CSSProperties } from "react";
import { CARD, LEDGER_2, RULE } from "./kit";

/** The classes every chip wears: the strip's 28px pill, room on the right for the chevron or the
 *  lock. `data-locked` on a locked chip keeps the hover border off it. */
export const CHIP_CLASS = "hcg-chip relative inline-flex items-center h-7 flex-shrink-0 rounded-full pl-3 pr-7 text-[12px]";

/** A chip's surface: white with a hairline, or for a locked filter dashed on the ledger tint. */
export const chipStyle = (locked: boolean): CSSProperties => ({
  background: locked ? LEDGER_2 : CARD,
  border: `1px ${locked ? "dashed" : "solid"} ${RULE}`,
  cursor: locked ? "not-allowed" : "pointer",
});
