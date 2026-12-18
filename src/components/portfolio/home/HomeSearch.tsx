"use client";
// "Find a screen" (DESIGN.md "Home"): a compact field in Home's PageBar whose matches drop down
// under it, so the page never scrolls for a search. An ARIA 1.2 combobox over layout/hubNav's
// search (filterHub: every word in a screen's name, purpose, parent, group or Simulated tag):
//   - typing opens the list: a count line, then each matching card's head and its matching
//     screens under it (icon, name, purpose, the Simulated tag);
//   - ↑/↓ move the active option (aria-activedescendant), Enter opens it (the first when none is
//     active), Esc closes the list and clears the field, leaving the field closes it;
//   - nothing matching says so, with names to try.
// A card's "+N more" puts its name in the field and focuses it, which opens the list on all of
// its screens. Nothing goes in the URL.
import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { TbSearch } from "react-icons/tb";
import { TextField } from "@/components/hcg/TextField";
import { SimulatedChip } from "@/components/hcg/SimulatedNotice";
import { iconOf } from "@/layout/navIcons";
import { SIMULATED_TAG, filterHub, hubGroups, purposeOf } from "@/layout/hubNav";
import type { NavGroup, NavLeaf } from "@/layout/sidebarNav";

type Option = { id: string; href: string; leaf: NavLeaf; head: boolean; context: string };

export default function HomeSearch({ id, menu, query, onQuery, inkOf }: {
  /** The field's id ("+N more" focuses it). */
  id: string;
  menu: NavGroup[];
  query: string;
  onQuery: (q: string) => void;
  /** The ink of a card's family, by its href, for its head's icon (the cards' own colour). */
  inkOf: (href: string) => string | undefined;
}) {
  const router = useRouter();
  const [focused, setFocused] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [active, setActive] = useState(-1);
  const all = useMemo(() => hubGroups(menu), [menu]);
  const view = useMemo(() => filterHub(all, query), [all, query]);
  // A head and its first view can share an href (Overview opens the dashboard), so ids are by place.
  const options = useMemo<Option[]>(() => view.groups.flatMap((g) => g.cards.flatMap((c) => [
    { href: c.item.href, leaf: c.item as NavLeaf, head: true, context: g.label },
    ...c.children.map((k) => ({ href: k.href, leaf: k, head: false, context: c.item.name })),
  ])).map((o, i) => ({ ...o, id: `${id}-o-${i}` })), [view, id]);
  const listId = `${id}-list`;
  const open = focused && !dismissed && query.trim().length > 0;
  const activeOption = open && active >= 0 ? options[active] : undefined;
  // Keep the active option in view as the arrows move through a long list.
  useEffect(() => {
    if (activeOption) document.getElementById(activeOption.id)?.scrollIntoView({ block: "nearest" });
  }, [activeOption]);

  const go = (o: Option | undefined) => {
    if (!o) return;
    setDismissed(true);
    router.push(o.href);
  };
  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      if (query) { e.preventDefault(); onQuery(""); setActive(-1); }
      setDismissed(true);
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (!options.length) return;
      e.preventDefault();
      setDismissed(false);
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActive((a) => (a < 0 ? (step > 0 ? 0 : options.length - 1) : (a + step + options.length) % options.length));
    } else if (e.key === "Enter" && open) {
      e.preventDefault();
      go(activeOption ?? options[0]);
    }
  };

  return (
    <div className="relative w-full text-left sm:w-[280px]">
      <TextField id={id} label="Find a screen" hideLabel type="search" value={query} autoComplete="off" spellCheck={false}
        placeholder="Find a screen" leading={<TbSearch size={16} />}
        role="combobox" aria-autocomplete="list" aria-expanded={open} aria-controls={listId}
        aria-activedescendant={activeOption?.id}
        onFocus={() => { setFocused(true); setDismissed(false); }}
        onBlur={() => { setFocused(false); setActive(-1); }}
        onChange={(e) => { onQuery(e.target.value); setDismissed(false); setActive(-1); }}
        onKeyDown={onKeyDown} />
      <p aria-live="polite" className="sr-only">{open ? (options.length ? `${view.shown} of ${view.total} screens match` : "No screen matches") : ""}</p>
      {open && (
        // Clicks on the list keep the focus in the field (mousedown is cancelled), so it stays open
        // until an option is chosen.
        <div onMouseDown={(e) => e.preventDefault()}
          className="absolute right-0 top-full z-50 mt-1 flex max-h-[min(60svh,440px)] w-[min(440px,calc(100vw-32px))] flex-col overflow-hidden rounded-control border border-rule bg-surface shadow-overlay">
          <p className="flex-shrink-0 border-b border-line px-3 py-2 text-meta text-sub tnum">
            {options.length ? `${view.shown} of ${view.total} screens` : `No screen matches “${query.trim()}”. Try Doctors, Near expiry or Prices.`}
          </p>
          <ul id={listId} role="listbox" aria-label="Screens" className="min-h-0 flex-1 overflow-y-auto py-1">
            {options.map((o, i) => {
              const Icon = iconOf(o.leaf.icon);
              const purpose = o.head ? null : purposeOf(o.leaf);
              return (
                <li key={o.id} id={o.id} role="option" aria-selected={i === active}
                  aria-label={[o.leaf.name, o.leaf.simulated ? SIMULATED_TAG : null, o.head ? o.context : purpose].filter(Boolean).join(": ")}
                  onMouseEnter={() => setActive(i)} onClick={() => go(o)}
                  className={`flex cursor-pointer items-start gap-2.5 py-1.5 pr-3 ${o.head ? "pl-3" : "pl-9"} ${i === active ? "bg-surface-tint" : ""} ${o.head && i > 0 ? "mt-1 border-t border-line pt-2" : ""}`}>
                  <Icon size={o.head ? 18 : 16} aria-hidden="true" className={`mt-px flex-shrink-0 ${o.head ? "" : "text-sub"}`} style={{ color: o.head ? inkOf(o.href) : undefined }} />
                  <span aria-hidden="true" className="flex min-w-0 flex-1 flex-col">
                    <span className="flex items-center gap-1.5">
                      <span className={o.head ? "text-body-sm font-semibold text-ink" : "text-body-sm font-medium text-ink"}>{o.leaf.name}</span>
                      {o.leaf.simulated && <SimulatedChip />}
                      {o.head && <span className="text-meta text-sub">{o.context}</span>}
                    </span>
                    {purpose && <span className="text-meta text-sub [text-wrap:pretty]">{purpose}</span>}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
