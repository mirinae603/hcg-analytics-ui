"use client";
// The filter strip's typeahead multi-select, for lists too long to send (Item, Manufacturer,
// Generic: thousands of items): a chip in the multi-select's style ("Manufacturer  PFIZER ▾") that
// opens a panel with a search box asking the server as the user types (debounced), the picks on
// top, ticked, and the results under them. Edits are staged in the panel as in the multi-select:
// Apply, or a click outside, commits them; Escape leaves the filter as it was. Nothing ticked is no
// filter (every item), so it can always be applied. At most `maxPicks` can be ticked (the
// backend's limit per filter).
//
// Names are kept in a page-wide map per field (`labels`), filled from every answer, and a pick a
// link brought is named by asking for its key once; a pick the data no longer holds (a stale or
// shared link, a name respelt by a rebuild) is then dropped with a short notice, since every request
// would refuse it. A filter the open tab does not apply is the
// strip's locked chip (MultiSelectFilterWithSearch's LockedChip). The list logic is ./searchSelect,
// which the node tests check.
import React, { useEffect, useId, useRef, useState } from "react";
import { Popover, PopoverButton, PopoverPanel } from "@headlessui/react";
import { TbChevronDown, TbSearch } from "react-icons/tb";
import { CARD, CORAL, INK, LINE, RULE, SUB } from "@/components/portfolio/ledger/kit";
import { CHIP_CLASS, chipStyle } from "@/components/portfolio/ledger/chip";
import { LockedChip } from "./MultiSelectFilterWithSearch";
import { toggleOne, type MultiOption } from "./multiSelect";
import { SEARCH_DEBOUNCE_MS, canPick, chipWords, droppedWords, keysNeedingLabels, mergePicked, reconcilePicks } from "./searchSelect";

export type SearchSelectProps = {
  /** The muted word on the chip: "Manufacturer". */
  label: string;
  /** What the chip says with nothing picked: "All manufacturers". */
  allLabel: string;
  /** The plural on the chip: "manufacturers". */
  noun: string;
  /** The noun for one pick: "manufacturer". */
  one: string;
  /** The keys picked; [] = no filter. */
  value: string[];
  onChange: (next: string[]) => void;
  /** The options matching a search ("" opens on the biggest). */
  search: (q: string) => Promise<MultiOption[]>;
  /** The options of exactly these keys (to name picks a link brought). */
  resolve: (keys: string[]) => Promise<MultiOption[]>;
  /** The names seen so far, shared by every chip of the same field. */
  labels: Map<string, MultiOption>;
  /** At most this many picks. */
  maxPicks: number;
  /** Set when the filter does not apply to the open tab: the reason. The chip is then locked. */
  locked?: string;
  /** What a locked chip shows ("Not per item"). */
  lockedLabel?: string;
};

const remember = (labels: Map<string, MultiOption>, options: readonly MultiOption[]) => { for (const o of options) labels.set(o.key, o); };

/** The open panel. Mounted while open, so it starts from the filter's value each time. */
function Panel({ p, close }: { p: SearchSelectProps; close: () => void }) {
  const [draft, setDraft] = useState<string[]>(() => [...p.value]);
  const [query, setQuery] = useState("");
  const [answer, setAnswer] = useState<{ q: string; options: MultiOption[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const listId = useId();

  // The results for the query, debounced while typing; the last answer stays until the next. The
  // caller's functions are read through a ref: a page re-render must not search again.
  const fns = useRef(p);
  fns.current = p;
  useEffect(() => {
    let dead = false;
    const q = query.trim();
    const t = setTimeout(() => {
      fns.current.search(q)
        .then((options) => { if (!dead) { remember(fns.current.labels, options); setAnswer({ q, options }); setError(null); } })
        .catch(() => { if (!dead) setError("The search failed, try again."); });
    }, q ? SEARCH_DEBOUNCE_MS : 0);
    return () => { dead = true; clearTimeout(t); };
  }, [query]);

  // Closing commits the draft (a click outside), unless Escape asked to leave it or Apply already
  // did; read through refs, as the multi-select does (the commit runs as the panel unmounts).
  const latest = useRef({ draft, p });
  latest.current = { draft, p };
  const settled = useRef(false);
  const commit = () => {
    const { draft: d, p: props } = latest.current;
    settled.current = true;
    const same = d.length === props.value.length && d.every((k) => props.value.includes(k));
    if (!same) props.onChange(d);
  };
  useEffect(() => {
    settled.current = false;
    return () => { if (!settled.current) commit(); };
  }, []);

  const shown = mergePicked(draft, p.labels, answer?.options ?? []);
  const full = draft.length >= p.maxPicks;

  return (
    <div onKeyDownCapture={(e) => { if (e.key === "Escape") settled.current = true; }}
      className="flex flex-col rounded-[12px]"
      style={{ background: CARD, border: `1px solid ${RULE}`, boxShadow: "0 18px 50px -20px rgba(99,72,56,.34), 0 4px 14px -6px rgba(99,72,56,.12)" }}>
      <div className="px-3 pt-3 pb-2" style={{ borderBottom: `1px solid ${LINE}` }}>
        <div className="relative">
          <TbSearch size={14} aria-hidden="true" className="absolute left-2.5 top-1/2 -translate-y-1/2" style={{ color: SUB }} />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} aria-label={`Search ${p.label}`} aria-controls={listId}
            placeholder={`Search ${p.noun}`} className="w-full h-8 rounded-lg pl-8 pr-2 text-[12.5px] focus:outline-none"
            style={{ border: `1px solid ${RULE}`, color: INK }} />
        </div>
        <p className="pt-1.5 text-[11px]" style={{ color: SUB }}>
          {query.trim() ? "Best matches first" : `The biggest ${p.noun} by spend; type to search`}{full ? ` · at most ${p.maxPicks} picked` : ""}
        </p>
      </div>
      <ul id={listId} aria-label={p.label} aria-busy={answer?.q !== query.trim()} className="max-h-[20rem] overflow-y-auto overscroll-contain py-1">
        {shown.map((o) => {
          const disabled = !canPick(draft, o.key, p.maxPicks);
          return (
            <li key={o.key}>
              <label className={`flex items-start gap-2 px-3.5 py-1.5 text-[12.5px] ${disabled ? "cursor-not-allowed" : "hcg-ss-option cursor-pointer"}`}
                style={{ color: disabled ? SUB : INK }}>
                <input type="checkbox" className="mt-0.5" checked={draft.includes(o.key)} disabled={disabled}
                  onChange={() => setDraft((d) => toggleOne(d, o.key))} style={{ accentColor: CORAL }} />
                <span className="min-w-0">
                  <span className="block">{o.label}</span>
                  {(o.hint || o.key !== o.label) && <span className="block text-[11px]" style={{ color: SUB }}>{[o.key !== o.label ? o.key : null, o.hint].filter(Boolean).join(" · ")}</span>}
                </span>
              </label>
            </li>
          );
        })}
        {error && <li className="px-3.5 py-2 text-[12px]" style={{ color: SUB }}>{error}</li>}
        {!error && answer && !shown.length && <li className="px-3.5 py-2 text-[12px]" style={{ color: SUB }}>Nothing matches “{query.trim()}”.</li>}
      </ul>
      <div className="flex items-center justify-between gap-2 px-3 py-2.5" style={{ borderTop: `1px solid ${LINE}` }}>
        <button type="button" onClick={() => setDraft([])} className="text-[12px] font-semibold rounded-md px-1.5 py-1" style={{ color: SUB }}>Clear</button>
        <button type="button" onClick={() => { commit(); close(); }}
          className="h-7 rounded-full px-3.5 text-[12px] font-semibold" style={{ background: INK, color: CARD }}>
          Apply
        </button>
      </div>
      <style jsx>{`.hcg-ss-option:hover{background:${LINE}}`}</style>
    </div>
  );
}

export default function SearchSelectFilter(p: SearchSelectProps) {
  // Picks a link brought are named once, by their keys; a re-render shows the names. The ones the
  // server does not know are dropped (in the server's spelling the rest stay) and said once.
  const [, named] = useState(0);
  const [dropped, setDropped] = useState(0);
  const missing = keysNeedingLabels(p.value, p.labels).join("\n");
  const fns = useRef(p);
  fns.current = p;
  useEffect(() => {
    if (!missing) return;
    let dead = false;
    const { resolve, labels } = fns.current;
    const asked = missing.split("\n");
    resolve(asked)
      .then((options) => {
        remember(labels, options);
        if (dead) return;
        const { value, onChange } = fns.current;
        const { next, dropped: gone } = reconcilePicks(value, asked, options);
        if (next.length !== value.length || next.some((k, i) => k !== value[i])) onChange(next);
        if (gone.length) setDropped(gone.length);
        named((n) => n + 1);
      })
      .catch(() => undefined);
    return () => { dead = true; };
  }, [missing]);

  if (p.locked != null) return <LockedChip label={p.label} shows={p.lockedLabel ?? p.allLabel} why={p.locked} />;
  const text = chipWords(p.value, p.labels, p.noun, p.allLabel);
  const notice = dropped ? droppedWords(dropped, p.noun, p.one) : null;
  return (
    <Popover className="relative flex-shrink-0 flex items-center gap-1.5">
      {({ open, close }) => (
        <>
          {/* Opening the chip clears the notice: the user has seen what is picked. */}
          <PopoverButton className={CHIP_CLASS} style={chipStyle(false)} aria-haspopup="dialog" aria-label={`${p.label}: ${text}`}
            onClick={() => setDropped(0)}>
            <span style={{ color: SUB }}>{p.label}</span>
            <span className="pl-1.5 font-semibold max-w-[14rem] truncate" style={{ color: INK }}>{text}</span>
            <span aria-hidden="true" className="absolute right-2.5 top-1/2 -translate-y-1/2" style={{ color: SUB }}>
              <TbChevronDown size={13} className={`transition-transform ${open ? "rotate-180" : ""}`} />
            </span>
          </PopoverButton>
          {notice && <span role="status" title={notice.full} className="text-[11px] whitespace-nowrap" style={{ color: CORAL }}>{notice.short}</span>}
          <PopoverPanel anchor={{ to: "bottom start", gap: 6 }} focus role="dialog" aria-label={`${p.label} filter`}
            className="min-w-[280px] max-w-[28rem]" style={{ zIndex: 60 }}>
            <Panel p={p} close={close} />
          </PopoverPanel>
        </>
      )}
    </Popover>
  );
}
