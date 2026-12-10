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
// A filter the open tab does not apply is drawn as the strip's locked chip (dashed, with a lock,
// the reason as its title and read out to a screen reader), never as a chip that changes nothing.
// The panel is anchored with Headless UI (portalled, so the strip's sideways scroll cannot clip
// it, and flipped when it would run off the screen). A filter may offer presets above the list
// (the MNC chip's "Overall MNC products"): a click sets the panel's pick to that preset. Search,
// Select All, presets and the words on the chip are ./multiSelect, which the node tests check.
import React, { useEffect, useId, useRef, useState } from "react";
import { Popover, PopoverButton, PopoverPanel } from "@headlessui/react";
import { TbChevronDown, TbLock, TbSearch } from "react-icons/tb";
import { CARD, CORAL, CORAL_INK, INK, LINE, RULE, SUB } from "@/components/portfolio/ledger/kit";
import { CHIP_CLASS, chipStyle } from "@/components/portfolio/ledger/chip";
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
};

/** A filter the open tab does not apply: dashed, with a lock, the reason as its title (shared with
 *  the search filters, SearchSelectFilter). */
export function LockedChip({ label, shows, why }: { label: string; shows: string; why: string }) {
  const id = useId();
  return (
    <span className={CHIP_CLASS} style={chipStyle(true)} title={why} data-locked="" aria-describedby={id}>
      <span style={{ color: SUB }}>{label}</span>
      <span className="pl-1.5 font-semibold" style={{ color: INK }}>{shows}</span>
      <span id={id} className="sr-only">{why}</span>
      <span aria-hidden="true" className="absolute right-2.5 top-1/2 -translate-y-1/2" style={{ color: SUB }}><TbLock size={12} /></span>
    </span>
  );
}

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
      className="flex flex-col rounded-[12px]"
      style={{ background: CARD, border: `1px solid ${RULE}`, boxShadow: "0 18px 50px -20px rgba(99,72,56,.34), 0 4px 14px -6px rgba(99,72,56,.12)" }}>
      {searchable && (
        <div className="px-3 pt-3">
          <div className="relative">
            <TbSearch size={14} aria-hidden="true" className="absolute left-2.5 top-1/2 -translate-y-1/2" style={{ color: SUB }} />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} aria-label={`Search ${p.label}`} aria-controls={listId}
              placeholder="Search" className="w-full h-8 rounded-lg pl-8 pr-2 text-[12.5px] focus:outline-none"
              style={{ border: `1px solid ${RULE}`, color: INK }} />
          </div>
        </div>
      )}
      {!!p.presets?.length && (
        <div role="group" aria-label={`${p.label} presets`} className="flex flex-wrap gap-1.5 px-3 pt-2.5">
          {p.presets.map((pre) => {
            const on = isPreset(draft, pre, p.options);
            return (
              <button key={pre.key} type="button" aria-pressed={on} onClick={() => setDraft(applyPreset(pre, p.options))}
                className="h-6 rounded-full px-2.5 text-[11.5px] font-semibold"
                style={{ border: `1px solid ${on ? INK : RULE}`, background: on ? INK : CARD, color: on ? CARD : INK }}>
                {pre.label}
              </button>
            );
          })}
        </div>
      )}
      <label className="flex items-center gap-2 px-3.5 pt-2.5 pb-2 text-[12.5px] font-semibold cursor-pointer" style={{ color: INK, borderBottom: `1px solid ${LINE}` }}>
        <input ref={allBox} type="checkbox" checked={all === "all"} disabled={!visible.some((o) => !o.disabled)}
          onChange={() => setDraft((d) => toggleAllVisible(d, visible))} style={{ accentColor: CORAL }} />
        Select All{query.trim() ? ` (${visible.length} shown)` : ""}
      </label>
      <ul id={listId} aria-label={p.label} className="max-h-[20rem] overflow-y-auto overscroll-contain py-1">
        {visible.map((o) => (
          <li key={o.key}>
            <label title={o.disabled ? o.hint : undefined}
              className={`flex items-start gap-2 px-3.5 py-1.5 text-[12.5px] ${o.disabled ? "cursor-not-allowed" : "hcg-ms-option cursor-pointer"}`}
              style={{ color: o.disabled ? SUB : INK }}>
              <input type="checkbox" className="mt-0.5" checked={draft.includes(o.key)} disabled={o.disabled}
                onChange={() => setDraft((d) => toggleOne(d, o.key))} style={{ accentColor: CORAL }} />
              <span className="min-w-0">
                <span className="block">{o.label}</span>
                {o.hint && <span className="block text-[11px]" style={{ color: SUB }}>{o.hint}</span>}
              </span>
            </label>
          </li>
        ))}
        {!visible.length && <li className="px-3.5 py-2 text-[12px]" style={{ color: SUB }}>Nothing matches “{query.trim()}”.</li>}
      </ul>
      <div className="flex items-center justify-between gap-2 px-3 py-2.5" style={{ borderTop: `1px solid ${LINE}` }}>
        <button type="button" onClick={() => setDraft([])} className="text-[12px] font-semibold rounded-md px-1.5 py-1" style={{ color: SUB }}>Clear</button>
        <span className="flex items-center gap-2">
          {!draft.length && emptyMeansAll && <span className="text-[11.5px]" style={{ color: CORAL_INK }}>Pick at least one</span>}
          <button type="button" disabled={!draft.length && emptyMeansAll} onClick={() => { commit(); close(); }}
            className="h-7 rounded-full px-3.5 text-[12px] font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
            style={{ background: INK, color: CARD }}>
            Apply
          </button>
        </span>
      </div>
      <style jsx>{`.hcg-ms-option:hover{background:${LINE}}`}</style>
    </div>
  );
}

export default function MultiSelectFilterWithSearch(p: MultiSelectProps) {
  if (p.locked != null) return <LockedChip label={p.label} shows={p.lockedLabel ?? p.allLabel} why={p.locked} />;
  const picked = p.options.filter((o) => p.value.includes(o.key));
  const text = p.summarize && picked.length > 1 ? p.summarize(picked) : chipText(p.value, p.options, p.allLabel, p.noun ?? "picked");
  return (
    <Popover className="relative flex-shrink-0">
      {({ open, close }) => (
        <>
          <PopoverButton className={CHIP_CLASS} style={chipStyle(false)} aria-haspopup="dialog" aria-label={`${p.label}: ${text}`}>
            <span style={{ color: SUB }}>{p.label}</span>
            <span className="pl-1.5 font-semibold max-w-[14rem] truncate" style={{ color: INK }}>{text}</span>
            <span aria-hidden="true" className="absolute right-2.5 top-1/2 -translate-y-1/2" style={{ color: SUB }}>
              <TbChevronDown size={13} className={`transition-transform ${open ? "rotate-180" : ""}`} />
            </span>
          </PopoverButton>
          {/* `focus` moves the keyboard into the panel: to the search box when there is one. */}
          <PopoverPanel anchor={{ to: "bottom start", gap: 6 }} focus role="dialog" aria-label={`${p.label} filter`}
            className="min-w-[240px] max-w-[26rem]" style={{ zIndex: 60 }}>
            <Panel p={p} close={close} />
          </PopoverPanel>
        </>
      )}
    </Popover>
  );
}
