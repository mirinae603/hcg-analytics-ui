"use client";
// The underline tabs (DESIGN.md "PageBar and tabs"), one component for the page bar and the
// detail drawer: body-sm words in sub, the open tab in ink 600 over a square 2px accent (HCG
// magenta) underline that sits on the bar's 1px rule. A tablist: the arrow keys move (./roving) and open the tab, Home and End jump, and
// each tab names the panel it controls. On a phone a page bar shows them as a drop-down instead
// (TabSelect): every view stays one tap away instead of scrolling off the edge.
import React, { useRef } from "react";
import { TbChevronDown } from "react-icons/tb";
import { rovingIndex } from "./roving";

/** A tab; consecutive tabs with the same `group` are drawn together behind a hairline and the
 *  group's caption ("Margin missed · Purchases · Duplicates"). */
export type TabItem<T extends string> = { key: T; label: string; title?: string; group?: string };

/** The id of tab `key` in the tab list `idBase`: the panel names it in aria-labelledby. */
export const tabId = (idBase: string, key: string) => `${idBase}-tab-${key}`;

export default function Tabs<T extends string>({ label, tabs, active, onTab, idBase, panelId, className = "" }: {
  /** The list's accessible name: "Formulary compliance views". */
  label: string;
  tabs: readonly TabItem<T>[];
  active: T;
  onTab: (t: T) => void;
  /** Prefix of the tabs' ids. */
  idBase: string;
  /** The id of the panel the tabs control. */
  panelId?: string;
  className?: string;
}) {
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const onKey = (e: React.KeyboardEvent) => {
    const i = tabs.findIndex((t) => t.key === active);
    const to = rovingIndex(e.key, i, tabs.length);
    if (to == null) return;
    e.preventDefault();
    onTab(tabs[to].key);
    refs.current[tabs[to].key]?.focus();
  };
  return (
    <div role="tablist" aria-label={label} onKeyDown={onKey} className={`flex items-stretch ${className}`}>
      {tabs.map((t, i) => {
        const on = t.key === active;
        // A group opens behind a hairline (after the first group), with its caption where the
        // screen is wide enough to hold the tabs and the captions on one row. Decoration for the
        // eye: each tab keeps its own name, so it is hidden from a screen reader.
        const opens = t.group && t.group !== tabs[i - 1]?.group;
        return (
          <React.Fragment key={t.key}>
            {opens && (
              <span aria-hidden="true" className="flex flex-shrink-0 items-center gap-2 px-1">
                {i > 0 && <span className="h-4 w-px bg-rule" />}
                <span className="hidden whitespace-nowrap text-meta text-sub 2xl:inline">{t.group}</span>
              </span>
            )}
            <button ref={(el) => { refs.current[t.key] = el; }} type="button" role="tab" id={tabId(idBase, t.key)}
              aria-selected={on} aria-controls={panelId} tabIndex={on ? 0 : -1} title={t.title}
              onClick={() => { if (!on) onTab(t.key); }}
              className={`relative whitespace-nowrap transition-colors px-2.5 text-body-sm duration-[180ms] ease-hcg focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent focus-visible:rounded-control
                ${on ? "font-semibold text-ink" : "font-medium text-sub hover:text-ink"}`}>
              {t.label}
              <span aria-hidden="true" className={`absolute inset-x-2 bottom-0 h-0.5 ${on ? "bg-accent" : "bg-transparent"}`} />
            </button>
          </React.Fragment>
        );
      })}
    </div>
  );
}

/** Consecutive tabs of one group, in order (a tab without a group is a group of its own). */
function groupsOf<T extends string>(tabs: readonly TabItem<T>[]): { group?: string; tabs: TabItem<T>[] }[] {
  const out: { group?: string; tabs: TabItem<T>[] }[] = [];
  for (const t of tabs) {
    const last = out[out.length - 1];
    if (last && t.group && last.group === t.group) last.tabs.push(t); else out.push({ group: t.group, tabs: [t] });
  }
  return out;
}

/** The tabs as a drop-down, for a phone: "Overview ▾" (a native select, so the phone's own
 *  picker opens), a grouped page's tabs under their groups' names. */
export function TabSelect<T extends string>({ label, tabs, active, onTab, className = "" }: {
  label: string;
  tabs: readonly TabItem<T>[];
  active: T;
  onTab: (t: T) => void;
  className?: string;
}) {
  return (
    <label className={`relative inline-flex h-8 items-center rounded-control border border-rule-strong bg-surface pl-3 pr-8 text-body-sm font-semibold text-ink has-[select:focus-visible]:outline-2 has-[select:focus-visible]:outline-offset-1 has-[select:focus-visible]:outline-accent ${className}`}>
      <span className="sr-only">{label}</span>
      <select value={active} onChange={(e) => onTab(e.target.value as T)}
        className="max-w-[12rem] appearance-none truncate bg-transparent focus:outline-none">
        {groupsOf(tabs).map((g) => (g.group
          ? <optgroup key={g.group} label={g.group}>{g.tabs.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}</optgroup>
          : g.tabs.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)))}
      </select>
      <TbChevronDown size={14} aria-hidden="true" className="pointer-events-none absolute right-2.5 text-sub" />
    </label>
  );
}
