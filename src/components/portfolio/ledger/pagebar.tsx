"use client";
// The two rows above a page's content (DESIGN.md "PageBar and tabs", "Filter strip and chips"):
//   PageBar     — one 52px row: the page's <h1> with an (i) holding what the page measures, the
//                 tabs (Spend's grouped behind captions; its section's views a segmented control
//                 under the bar), and on the
//                 right the source and "data as of", said once per page rather than per chart;
//                 that line wraps (in its own column, then under the tabs) rather than being
//                 cut. On a phone the tabs are a drop-down ("Overview ▾").
//   FilterStrip — the page's primary chips ("Month  Aug-26 ▾"), led by what the figures are read
//                 from where that changes (Spend's Sales / Purchases), then "More filters · n set"
//                 for the rest, Reset once anything is narrowed, Value ↔ Quantity, and at the right
//                 end the unit the figures are in ("₹ in lakhs"). The selection in words says what
//                 the chips already show, so it prints below 1024px only (say it once); the chips
//                 wrap to a second row rather than run off the edge or truncate. A chip is a single choice (a native
//                 select), a searchable multi-select (common/MultiSelectFilterWithSearch) or a
//                 typeahead over a list the server searches (common/SearchSelectFilter); a
//                 narrowed one is tinted with an × that clears it, a locked one says why on a tap.
//                 On a phone the row is a "Filters (n)" button opening a bottom sheet with every
//                 chip stacked, and the words line under it.
import React, { useEffect, useId, useState } from "react";
import { createPortal } from "react-dom";
import { Popover, PopoverButton, PopoverPanel } from "@headlessui/react";
import { TbAdjustmentsHorizontal, TbX } from "react-icons/tb";
import MultiSelectFilterWithSearch, { type MultiSelectProps } from "@/components/common/MultiSelectFilterWithSearch";
import SearchSelectFilter, { type SearchSelectProps } from "@/components/common/SearchSelectFilter";
import Tabs, { TabSelect, tabId, type TabItem } from "@/components/hcg/Tabs";
import { InfoPopover } from "@/components/hcg/InfoPopover";
import Button, { buttonClass } from "@/components/hcg/Button";
import Segmented from "@/components/hcg/Segmented";
import { ChipChevron, ClearableChip, LockedChip } from "@/components/hcg/FilterChip";
import { usePageFrame } from "@/components/hcg/PageFrame";
import { useModalDialog } from "@/hooks/useModalDialog";
import { useMinWidth } from "@/hooks/useMinWidth";
import { DURATION } from "@/styles/tokens";
import { CHIP_LABEL_CLASS, CHIP_VALUE_CLASS, chipClass, chipState, narrowedCount, type ChipState } from "./chip";

// ─────────────────────────────────────────────────────────────────────────────
// PageBar
// ─────────────────────────────────────────────────────────────────────────────
export type BarTab<T extends string> = TabItem<T>;

/** A page's tabs: which there are, the open one, and what picking one does. */
type BarTabs<T extends string> = { tabs: BarTab<T>[]; active: T; onTab: (t: T) => void };

export function PageBar<T extends string, U extends string = string>({ title, about, tabs, active, onTab, subTabs, right }: {
  title: string;
  /** What the page measures, behind the (i): a sentence, or a short list (Home's sources). */
  about?: React.ReactNode;
  /** The page's tabs; a `group` on them draws each group behind a hairline and its caption. A page
   *  with one view (Home, Admin) has none. */
  subTabs?: { tabs: BarTab<U>[]; active: U; onTab: (u: U) => void };
  /** The right end: "HIS IP + OP sales · data as of 10-Oct-26". */
  right?: React.ReactNode;
} & (BarTabs<T> | { tabs?: undefined; active?: undefined; onTab?: undefined })) {
  const idBase = useId().replace(/:/g, "");
  const frame = usePageFrame();
  const setLabelledBy = frame?.setLabelledBy;
  const hasTabs = tabs != null && tabs.length > 0 && active != null && onTab != null;
  // The open tab labels the content its frame holds.
  useEffect(() => {
    if (!hasTabs) return;
    setLabelledBy?.(tabId(idBase, active));
    return () => setLabelledBy?.(null);
  }, [setLabelledBy, idBase, active, hasTabs]);

  const views = `${title} views`;
  const subLabel = `${tabs?.find((t) => t.key === active)?.label ?? title} views`;
  const sub = subTabs && subTabs.tabs.length > 0 ? subTabs : null;
  return (
    <>
      {/* In fit mode the AI Analyst's launcher docks over the bar's right end: 44px are kept free. */}
      <div className="flex min-h-[52px] min-w-0 flex-wrap items-center gap-x-3 border-b border-rule fit:onescreen:pr-11">
        {/* A long title (a simulated KPI's full name) wraps inside the row on a phone, never past it. */}
        <div className="flex min-w-0 max-w-full flex-shrink-0 items-center gap-1 py-2">
          <h1 className="min-w-0 text-page-title text-ink [text-wrap:balance]">{title}</h1>
          {about && <InfoPopover topic={title}>{about}</InfoPopover>}
        </div>
        {hasTabs && (
          <>
            <div className="no-scrollbar hidden h-[52px] min-w-0 items-stretch overflow-x-auto sm:flex">
              <Tabs label={views} tabs={tabs} active={active} onTab={onTab} idBase={idBase} panelId={frame?.contentId} />
            </div>
            <div className="pb-2 sm:hidden">
              <TabSelect label={views} tabs={tabs} active={active} onTab={onTab} />
            </div>
          </>
        )}
        {/* A small basis keeps it beside the tabs, wrapping inside its own column (two short lines
            fit the 52px row), before it drops to a line of its own. */}
        {right && <div className="ml-auto min-w-0 flex-[1_1_10rem] py-2 text-right text-meta text-sub [text-wrap:balance]">{right}</div>}
      </div>
      {sub && <Segmented label={subLabel} options={sub.tabs} value={sub.active} onChange={sub.onTab} className="self-start" />}
    </>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// FilterStrip
// ─────────────────────────────────────────────────────────────────────────────
export type FilterOption = { key: string; label: string; disabled?: boolean };
/** A single-choice chip (a native select). */
export type SingleControl = {
  kind?: "single";
  key: string;
  /** The muted word inside the chip: "Month". */
  label: string;
  value: string;
  options: FilterOption[];
  onChange: (v: string) => void;
  /** Set when the filter does not apply to the open tab: the reason. The chip shows `value` (the
   *  fixed one) and cannot be changed. */
  locked?: string;
  /** The value differs from the page's default (ledger/chip isNarrowed). */
  narrowed?: boolean;
  /** Puts the filter back to the page's default (the narrowed chip's ×). */
  onClear?: () => void;
};
/** A searchable multi-select chip: its props as the component takes them. */
export type MultiControl = { kind: "multi"; key: string; props: MultiSelectProps };
/** A typeahead multi-select chip over a list the server searches (Item, Manufacturer, Generic). */
export type SearchControl = { kind: "search"; key: string; props: SearchSelectProps };
export type FilterControl = SingleControl | MultiControl | SearchControl;

/** The state a control's chip is drawn in. */
export function controlState(c: FilterControl): ChipState {
  if (c.kind === "multi" || c.kind === "search") return chipState({ locked: c.props.locked != null, narrowed: c.props.narrowed });
  return chipState({ locked: c.locked != null, narrowed: c.narrowed });
}

function Chip({ c }: { c: SingleControl }) {
  const id = useId();
  if (c.locked != null) return <LockedChip label={c.label} shows={c.options.find((o) => o.key === c.value)?.label ?? c.value} why={c.locked} />;
  const state = controlState(c);
  return (
    <ClearableChip label={c.label} narrowed={state === "narrowed"} onClear={c.onClear}>
      <label htmlFor={id} className={chipClass(state)}>
        <span className={CHIP_LABEL_CLASS}>{c.label}</span>
        <select id={id} value={c.value} onChange={(e) => c.onChange(e.target.value)}
          className={`cursor-pointer appearance-none bg-transparent focus:outline-none ${CHIP_VALUE_CLASS[state]}`}>
          {c.options.map((o) => <option key={o.key} value={o.key} disabled={o.disabled}>{o.label}</option>)}
        </select>
        {state !== "narrowed" && <ChipChevron />}
      </label>
    </ClearableChip>
  );
}

function Control({ c }: { c: FilterControl }) {
  return c.kind === "multi" ? <MultiSelectFilterWithSearch {...c.props} />
    : c.kind === "search" ? <SearchSelectFilter {...c.props} />
    : <Chip c={c} />;
}

/** "More filters · 2 set": the strip's other chips in a popover. */
function MoreFilters({ controls }: { controls: FilterControl[] }) {
  const n = narrowedCount(controls.map(controlState));
  const state = chipState({ narrowed: n > 0 });
  return (
    <Popover className="relative flex-shrink-0">
      {({ open }) => (
        <>
          <PopoverButton className={chipClass(state)} aria-haspopup="dialog">
            <span className={`font-semibold ${n > 0 ? "text-accent-deep" : "text-ink"}`}>More filters</span>
            {n > 0 && <span className={`${CHIP_LABEL_CLASS} pl-1`}>· {n} set</span>}
            <ChipChevron open={open} />
          </PopoverButton>
          <PopoverPanel anchor={{ to: "bottom start", gap: 6 }} focus role="dialog" aria-label="More filters"
            className="z-[65] flex max-w-[min(30rem,calc(100vw-16px))] flex-wrap gap-2 rounded-control border border-rule bg-surface p-3 shadow-overlay">
            {controls.map((c) => <Control key={c.key} c={c} />)}
          </PopoverPanel>
        </>
      )}
    </Popover>
  );
}

/** The phone's filter sheet: every chip stacked, Reset and Done. Chips apply as they change, so
 *  Done only closes it. */
function FilterSheet({ open, onClose, controls, n, onReset, lead, children }: {
  open: boolean; onClose: () => void; controls: FilterControl[]; n: number; onReset?: () => void;
  /** The strip's lead (Spend's data source) and a page's own controls (its Brand), stacked with the chips. */
  lead?: React.ReactNode; children?: React.ReactNode;
}) {
  const titleId = useId();
  const { mounted, shown, panelRef } = useModalDialog<HTMLDivElement>({ open, onClose, slideMs: DURATION.drawer });
  if (!mounted || typeof document === "undefined") return null;
  return createPortal(
    <>
      <div aria-hidden="true" onClick={onClose}
        className={`fixed inset-0 z-[60] bg-scrim transition-opacity duration-300 ease-hcg ${shown ? "opacity-100" : "opacity-0"}`} />
      <div ref={panelRef} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}
        className={`fixed inset-x-0 bottom-0 z-[61] flex max-h-[85svh] flex-col rounded-t-card bg-surface shadow-overlay outline-none transition-transform duration-300 ease-hcg ${shown ? "translate-y-0" : "translate-y-full"}`}>
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <h2 id={titleId} className="text-section text-ink">Filters{n ? ` (${n})` : ""}</h2>
          <Button variant="icon" aria-label="Close filters" onClick={onClose} icon={<TbX size={18} aria-hidden="true" />} />
        </div>
        <div className="scroll-inner flex flex-1 flex-col items-start gap-2.5 overflow-y-auto px-4 py-4">
          {lead}
          {controls.map((c) => <Control key={c.key} c={c} />)}
          {children}
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-line px-4 py-3">
          {onReset && n > 0 && <Button variant="ghost" onClick={onReset}>Reset</Button>}
          <Button variant="primary" onClick={onClose}>Done</Button>
        </div>
      </div>
    </>,
    document.body,
  );
}

export function FilterStrip({ controls, more = [], onReset, selection, unit, lead, trail, extraNarrowed = 0, children }: {
  /** The primary chips, in one row. */
  controls: FilterControl[];
  /** The rest, under "More filters · n set". */
  more?: FilterControl[];
  /** Puts every filter back to the page's default; Reset shows once anything is narrowed. */
  onReset?: () => void;
  /** The selection in words ("KR Bangalore · Aug-26 · IP only"): below 1024px only, where the
   *  chips sit behind the Filters button. A node that says more than the chips (Spend's brand
   *  gain) shows at every width. */
  selection?: React.ReactNode;
  /** The unit the figures are in, at the strip's right end: "₹ in lakhs". */
  unit?: string;
  /** Before the chips: what the figures are read from (Spend's "Sales" / "Purchases"). */
  lead?: React.ReactNode;
  /** After the chips, More and Reset: how the figures are counted (Value ↔ Quantity). On a phone
   *  it stays beside the Filters button: a view choice, not a filter. */
  trail?: React.ReactNode;
  /** How many of `children` are narrowed (Spend's Brand, when one is picked): counted with the
   *  chips' own for Reset and the count. */
  extraNarrowed?: number;
  /** Controls of a page's own after the chips (Spend's Brand search), drawn in the same chip style. */
  children?: React.ReactNode;
}) {
  const [sheet, setSheet] = useState(false);
  // One layout is mounted, never both: a chip's own state and requests exist once.
  const desktop = useMinWidth(640);
  // From 1024px every chip is in sight, so the words would say it twice.
  const wide = useMinWidth(1024);
  const words = selection != null && (typeof selection !== "string" || !wide) ? selection : null;
  const end = [words, unit].filter((x) => x != null && x !== "");
  const all = [...controls, ...more];
  const n = narrowedCount(all.map(controlState)) + extraNarrowed;
  if (desktop) {
    // The chips wrap onto a second row rather than run off the edge: every primary chip, More,
    // Reset and the switch stay in sight at 1366 and 1440, and the words take the rest of the last
    // row (or one of their own).
    return (
      <div role="group" aria-label="Filters" className="flex min-w-0 flex-wrap items-center gap-2 py-[3px]">
        {lead}
        {controls.map((c) => <Control key={c.key} c={c} />)}
        {children}
        {more.length > 0 && <MoreFilters controls={more} />}
        {onReset && n > 0 && <Button variant="ghost" size="sm" onClick={onReset}>Reset</Button>}
        {trail && <span aria-hidden="true" className="mx-0.5 h-4 w-px bg-rule" />}
        {trail}
        {end.length > 0 && (
          <p className="ml-auto min-w-0 flex-[0_1_auto] pl-1 text-right text-meta text-sub [text-wrap:pretty]">
            {end.map((x, i) => <React.Fragment key={i}>{i ? " · " : ""}{x}</React.Fragment>)}
          </p>
        )}
      </div>
    );
  }
  return (
    <div role="group" aria-label="Filters" className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setSheet(true)} aria-haspopup="dialog" className={`${buttonClass("secondary")} h-10`}>
          <TbAdjustmentsHorizontal size={16} aria-hidden="true" />
          Filters{n ? ` (${n})` : ""}
        </button>
        {trail}
      </div>
      {(selection != null || unit) && (
        <p className="text-meta text-sub [text-wrap:pretty]">{[selection, unit].filter((x) => x != null && x !== "").map((x, i) => <React.Fragment key={i}>{i ? " · " : ""}{x}</React.Fragment>)}</p>
      )}
      <FilterSheet open={sheet} onClose={() => setSheet(false)} controls={all} n={n} onReset={onReset} lead={lead}>{children}</FilterSheet>
    </div>
  );
}
