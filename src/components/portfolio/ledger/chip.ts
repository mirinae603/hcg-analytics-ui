// The filter chip's look and state, shared by the strip's single-choice chips (pagebar FilterStrip),
// the searchable multi-select (common/MultiSelectFilterWithSearch) and the typeahead
// (common/SearchSelectFilter). A chip is in one of three states (DESIGN.md "Filter strip and
// chips"):
//   default  — a white 32px chip with 4px corners and a rule-strong hairline (field-edge on hover):
//              the filter is at the page's default;
//   narrowed — its value differs from the page's default: the accent tint, a 1px accent frame, the
//              value in accent-deep, and an × that puts it back (the × is the cue that does not
//              rely on colour);
//   locked   — the open tab does not apply the filter: the neutral tint with no frame, a lock, and
//              a click that says why.
// Classes only (Tailwind reads them from here); tests/dashboard/chipState checks the logic.

export type ChipState = "default" | "narrowed" | "locked";

/** A locked chip stays locked whatever its value; otherwise narrowed or not. */
export function chipState({ locked = false, narrowed = false }: { locked?: boolean; narrowed?: boolean }): ChipState {
  return locked ? "locked" : narrowed ? "narrowed" : "default";
}

/** Whether a filter's value differs from the page's default (lib/filterStrip, beside the strip's
 *  other rules). */
export { isNarrowed } from "@/lib/filterStrip";

/** How many of a strip's chips are narrowed: the count "More filters · 2 set" and "Filters (2)"
 *  show. */
export const narrowedCount = (states: readonly ChipState[]): number => states.filter((s) => s === "narrowed").length;

/** The classes every chip wears: 4px corners, 32px tall (the touch target), 30px in fit mode so the
 *  one-screen grid keeps round 2's height (1366x768 has none to spare), room on the right for the chevron,
 *  the lock or the × (24px), the accent focus ring (on the chip itself, or around a native select
 *  inside it). */
const CHIP_BASE = "relative inline-flex items-center h-8 fit:h-[30px] max-w-full flex-shrink-0 rounded-control pl-3 pr-8 text-meta whitespace-nowrap"
  + " transition-colors duration-[180ms] ease-hcg"
  + " focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
  + " has-[select:focus-visible]:outline-2 has-[select:focus-visible]:outline-offset-2 has-[select:focus-visible]:outline-accent";

const CHIP_SURFACE: Record<ChipState, string> = {
  default: "bg-surface border border-rule-strong hover:border-field-edge",
  narrowed: "bg-accent-tint border border-accent",
  locked: "bg-surface-tint border border-transparent",
};

/** A chip in `state`. */
export const chipClass = (state: ChipState): string => `${CHIP_BASE} ${CHIP_SURFACE[state]}`;

/** A chip that is a note, not a filter (where the figures come from): the neutral tint, a solid
 *  rule-strong hairline. */
export const NOTE_CHIP_CLASS = `${CHIP_BASE} bg-surface-tint border border-rule-strong hover:border-field-edge`;

/** The muted word ("Month"). */
export const CHIP_LABEL_CLASS = "text-sub";

/** The value's words ("Aug-26") in each state. */
export const CHIP_VALUE_CLASS: Record<ChipState, string> = {
  default: "pl-1.5 text-ink font-semibold",
  narrowed: "pl-1.5 text-accent-deep font-semibold",
  locked: "pl-1.5 text-sub font-medium",
};

/** Where the chevron, the lock or the × sit: the chip's right end. */
export const CHIP_END_CLASS = "absolute right-[4px] top-1/2 -translate-y-1/2 inline-flex items-center justify-center w-6 h-6 rounded-mark";
