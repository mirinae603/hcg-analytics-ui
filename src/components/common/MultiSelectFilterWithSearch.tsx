"use client";
// The searchable multi-select every dashboard filter uses (Year, Month, Region, Unit, Patients,
// Material, Payer, Payer group, Formulary status, MNC), as in HCG's payer list: a chip in the filter strip's
// style ("Unit  3 units ▾") that opens a panel with a search box, a "Select All" box over the
// options the search shows, and a ticked list. Edits are staged in the panel: Apply, or closing it
// by a click outside, commits them; Escape leaves the filter as it was. Nothing ticked cannot be
// applied ("Pick at least one"). A value of [] is every option, and ticking every option gives []
// back, so the page sends no filter for it; a filter where [] is "nothing picked" instead (the
// Year) says so with `emptyMeansAll` false, and may then be applied empty.
//
// A filter the open tab does not apply is drawn as the strip's locked chip (dashed, with a lock; a
// tap says why), never as a chip that changes nothing. A filter away from the page's default is
// narrowed: tinted, with an × that clears it (ledger/chip, hcg/FilterChip).
// The panel is anchored with Headless UI (portalled, so the strip's sideways scroll cannot clip
// it, and flipped when it would run off the screen). A filter may offer presets above the list
// (the MNC chip's "Overall MNC products"): a click sets the panel's pick to that preset. Search,
// Select All, presets and the words on the chip are ./multiSelect, which the node tests check.
import React, { useEffect, useId, useRef, useState } from "react";
import { Popover, PopoverButton, PopoverPanel } from "@headlessui/react";
import { TbSearch } from "react-icons/tb";
import { CHIP_LABEL_CLASS, CHIP_VALUE_CLASS, chipClass, chipState } from "@/components/portfolio/ledger/chip";
import { ChipChevron, ClearableChip, LockedChip } from "@/components/hcg/FilterChip";
import { buttonClass } from "@/components/hcg/Button";
import {
  SEARCH_FROM, applyPreset, chipText, committed, draftOf, filterOptions, isPreset, selectAllState, toggleAllVisible, toggleOne,
  type MultiOption, type MultiPreset,
} from "./multiSelect";

export type { MultiOption, MultiPreset };

export type MultiSelectProps = {
  /** The muted word on the chip: "Unit". */
  label: string;
  /** What the chip says for every option: "All units". */
  allLabel: string;
  options: MultiOption[];
  /** The keys picked; [] = every option. */
  value: string[];
  /** The new pick: [] when every option that can be picked is. */
  onChange: (next: string[]) => void;
  /** Show the search box; by default from SEARCH_FROM options up. */
  searchable?: boolean;
  /** Set when the filter does not apply to the open tab: the reason. The chip is then locked. */
  locked?: string;
  /** What a locked chip shows ("Not for purchases"). */
  lockedLabel?: string;
  /** The chip's words for a pick of several (months as a span); by default "N <noun>". */
  summarize?: (picked: MultiOption[]) => string;
  /** The plural on the chip: "units". */
  noun?: string;
  /** False when [] means nothing picked rather than every option (the Year: a year picked shows
   *  its every month, no year the latest). A whole pick then stays a pick. Default true. */
  emptyMeansAll?: boolean;
  /** Ready-made picks offered above the list. */
  presets?: MultiPreset[];
  /** The value differs from the page's default (ledger/chip isNarrowed): the chip is tinted. */
  narrowed?: boolean;
  /** Puts the filter back to the page's default: the narrowed chip's ×. */
  onClear?: () => void;
};

/** The panel's search box (shared with SearchSelectFilter). */
export const SEARCH_INPUT_CLASS = "h-8 w-full rounded-control border border-field-edge bg-surface pl-8 pr-2 text-body-sm text-ink placeholder:text-placeholder focus:border-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent";
/** The open panel's box (shared with SearchSelectFilter). */
export const PANEL_CLASS = "flex flex-col rounded-control border border-rule bg-surface shadow-overlay";

/** The open panel. Mounted while open, so it starts from the filter's value each time. */
function Panel({ p, close }: { p: MultiSelectProps; close: () => void }) {
  const emptyMeansAll = p.emptyMeansAll ?? true;
  const [draft, setDraft] = useState(() => draftOf(p.value, p.options, emptyMeansAll));
  const [query, setQuery] = useState("");
  const allBox = useRef<HTMLInputElement>(null);
  const listId = useId();
  const searchable = p.searchable ?? p.options.length > SEARCH_FROM;
  const visible = filterOptions(p.options, query);
  const all = selectAllState(draft, visible);

  // Closing commits the draft (a click outside), unless Escape asked to leave it or Apply already
  // did. Read through refs: the commit runs as the panel unmounts.
  const latest = useRef({ draft, p });
  latest.current = { draft, p };
  const settled = useRef(false);
  const commit = () => {
    const { draft: d, p: props } = latest.current;
    settled.current = true;
    const next = committed(d, props.value, props.options, props.emptyMeansAll ?? true);
    if (next) props.onChange(next);
  };
  // The flag is reset on every setup: React's StrictMode (next dev) runs a mount's cleanup and
  // setup twice, and refs outlive that, so a flag left set would skip the real close's commit.
  useEffect(() => {
    settled.current = false;
    return () => { if (!settled.current) commit(); };
  }, []);

  useEffect(() => { if (allBox.current) allBox.current.indeterminate = all === "some"; }, [all]);

  return (
    <div onKeyDownCapture={(e) => { if (e.key === "Escape") settled.current = true; }}
      className={PANEL_CLASS}>
      {searchable && (
        <div className="px-3 pt-3">
          <div className="relative">
            <TbSearch size={14} aria-hidden="true" className="absolute left-2.5 top-1/2 -translate-y-1/2 text-sub" />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} aria-label={`Search ${p.label}`} aria-controls={listId}
              placeholder="Search" className={SEARCH_INPUT_CLASS} />
          </div>
        </div>
      )}
      {!!p.presets?.length && (
        <div role="group" aria-label={`${p.label} presets`} className="flex flex-wrap gap-1.5 px-3 pt-2.5">
          {p.presets.map((pre) => {
            const on = isPreset(draft, pre, p.options);
            return (
              <button key={pre.key} type="button" aria-pressed={on} onClick={() => setDraft(applyPreset(pre, p.options))}
                className={`h-7 rounded-control border px-2.5 text-meta font-semibold focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent ${on ? "border-accent bg-accent-tint text-accent-deep" : "border-rule-strong bg-surface text-ink hover:bg-surface-tint"}`}>
                {pre.label}
              </button>
            );
          })}
        </div>
      )}
      <label className="flex cursor-pointer items-center gap-2 border-b border-line px-3.5 pb-2 pt-2.5 text-body-sm font-semibold text-ink">
        <input ref={allBox} type="checkbox" checked={all === "all"} disabled={!visible.some((o) => !o.disabled)}
          onChange={() => setDraft((d) => toggleAllVisible(d, visible))} />
        Select All{query.trim() ? ` (${visible.length} shown)` : ""}
      </label>
      <ul id={listId} aria-label={p.label} className="scroll-inner max-h-[20rem] overflow-y-auto overscroll-contain py-1">
        {visible.map((o) => (
          <li key={o.key}>
            <label title={o.disabled ? o.hint : undefined}
              className={`flex items-start gap-2 px-3.5 py-1.5 text-body-sm ${o.disabled ? "cursor-not-allowed text-sub" : "cursor-pointer text-ink hover:bg-surface-sunk"}`}>
              <input type="checkbox" className="mt-0.5" checked={draft.includes(o.key)} disabled={o.disabled}
                onChange={() => setDraft((d) => toggleOne(d, o.key))} />
              <span className="min-w-0">
                <span className="block">{o.label}</span>
                {o.hint && <span className="block text-meta text-sub">{o.hint}</span>}
              </span>
            </label>
          </li>
        ))}
        {!visible.length && <li className="px-3.5 py-2 text-meta text-sub">Nothing matches “{query.trim()}”.</li>}
      </ul>
      <div className="flex items-center justify-between gap-2 border-t border-line px-3 py-2.5">
        <button type="button" onClick={() => setDraft([])} className={buttonClass("ghost")}>Clear</button>
        <span className="flex items-center gap-2">
          {!draft.length && emptyMeansAll && <span className="text-meta text-bad-ink">Pick at least one</span>}
          <button type="button" disabled={!draft.length && emptyMeansAll} onClick={() => { commit(); close(); }} className={buttonClass("primary", "sm")}>
            Apply
          </button>
        </span>
      </div>
    </div>
  );
}

export default function MultiSelectFilterWithSearch(p: MultiSelectProps) {
  if (p.locked != null) return <LockedChip label={p.label} shows={p.lockedLabel ?? p.allLabel} why={p.locked} />;
  const picked = p.options.filter((o) => p.value.includes(o.key));
  const text = p.summarize && picked.length > 1 ? p.summarize(picked) : chipText(p.value, p.options, p.allLabel, p.noun ?? "picked");
  const state = chipState({ narrowed: p.narrowed });
  return (
    <ClearableChip label={p.label} narrowed={state === "narrowed"} onClear={p.onClear}>
      <Popover className="relative flex-shrink-0">
        {({ open, close }) => (
          <>
            <PopoverButton className={chipClass(state)} aria-haspopup="dialog" aria-label={`${p.label}: ${text}`}>
              <span className={CHIP_LABEL_CLASS}>{p.label}</span>
              <span className={`${CHIP_VALUE_CLASS[state]} max-w-[14rem] truncate`}>{text}</span>
              {state !== "narrowed" && <ChipChevron open={open} />}
            </PopoverButton>
            {/* `focus` moves the keyboard into the panel: to the search box when there is one. */}
            <PopoverPanel anchor={{ to: "bottom start", gap: 6 }} focus role="dialog" aria-label={`${p.label} filter`}
              className="z-[70] min-w-[240px] max-w-[26rem]">
              <Panel p={p} close={close} />
            </PopoverPanel>
          </>
        )}
      </Popover>
    </ClearableChip>
  );
}
