"use client";
// @-mention picker. Type "@" → first choose WHAT to reference (Items, Categories,
// Manufacturers, Vendors, Hospitals). Pick one → browse a curated list (top by
// importance) and keep typing to filter within it. Or type "@abc" to search across
// everything. Selecting inserts the exact quoted name into the question.
//
// For a screen reader the text box keeps its own role (a <textarea> cannot be a combobox)
// and points at the open list: the list is a listbox, each choice an option, and the
// highlighted one is the box's active descendant, so arrowing through it is read out.
import React, { useEffect, useId, useRef, useState } from "react";
import type { IconType } from "react-icons";
import { TbPill, TbTruck, TbBuildingFactory2, TbCategory2, TbBuildingHospital, TbChevronRight, TbChevronLeft, TbSearch } from "react-icons/tb";
import { apiFetch } from "@/utils/api";
import { TEXTAREA_MAX_FLOATER_PX, TEXTAREA_MAX_PAGE_PX, type ChatVariant } from "./chatLayout";
import { T } from "./theme";
import GlobalStyle from "./GlobalStyle";

type Mention = { type: string; label: string };
// One neutral tile for every type: the five hues this had were the only colour on the
// surface that meant nothing (theme.ts keeps colour for meaning).
/** Each reference type: its icon, its name as a list ("Categories") and as one match's tag ("Category"). */
const TYPE_META: Record<string, { Icon: IconType; label: string; one: string; hint: string }> = {
  item: { Icon: TbPill, label: "Items", one: "Item", hint: "products & SKUs" },
  category: { Icon: TbCategory2, label: "Categories", one: "Category", hint: "material groups" },
  manufacturer: { Icon: TbBuildingFactory2, label: "Manufacturers", one: "Manufacturer", hint: "brands" },
  vendor: { Icon: TbTruck, label: "Vendors", one: "Vendor", hint: "suppliers" },
  hospital: { Icon: TbBuildingHospital, label: "Hospitals", one: "Hospital", hint: "billing units" },
};
const TYPES = ["item", "category", "manufacturer", "vendor", "hospital"];

export default function MentionTextarea({ value, onChange, onSubmit, disabled, placeholder, variant, ariaLabel }: {
  value: string; onChange: (v: string) => void; onSubmit: () => void; disabled?: boolean; placeholder?: string;
  /** The full page's box grows taller and sets its text a little larger than the pop-up's. */
  variant: ChatVariant;
  /** The text box's accessible name. */
  ariaLabel: string;
}) {
  const taRef = useRef<HTMLTextAreaElement>(null);
  const listId = useId();
  const maxH = variant === "page" ? TEXTAREA_MAX_PAGE_PX : TEXTAREA_MAX_FLOATER_PX;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeType, setActiveType] = useState<string | null>(null);
  const [items, setItems] = useState<Mention[]>([]);
  const [idx, setIdx] = useState(0);
  const [loading, setLoading] = useState(false);
  const rangeRef = useRef<{ start: number; end: number } | null>(null);
  const seqRef = useRef(0);
  const kbRef = useRef(false);          // true while navigating by keyboard (so mouse-hover doesn't hijack)
  const optsRef = useRef<HTMLDivElement>(null);

  const phase: "types" | "values" = (!activeType && query === "") ? "types" : "values";
  const list = phase === "types" ? TYPES : items;
  const listLen = phase === "types" ? TYPES.length : items.length;

  useEffect(() => { const ta = taRef.current; if (!ta) return; ta.style.height = "auto"; ta.style.height = Math.min(ta.scrollHeight, maxH) + "px"; }, [value, maxH]);

  // fetch values (browse when query empty + a type is active; search otherwise). Through
  // apiFetch, which signs the call in: /ai/mentions needs a login, and the bare fetch this
  // used was answered 401 every time, so the picker only ever said "No matches".
  useEffect(() => {
    if (!open || phase === "types") { return; }
    const seq = ++seqRef.current; setLoading(true);
    const t = setTimeout(() => {
      apiFetch<{ items?: Mention[] }>(`/ai/mentions?q=${encodeURIComponent(query)}${activeType ? `&type=${activeType}` : ""}&limit=40`)
        .then((d) => { if (seq === seqRef.current) { setItems(d.items || []); setIdx(0); setLoading(false); } })
        .catch(() => { if (seq === seqRef.current) { setItems([]); setLoading(false); } });
    }, 140);
    return () => clearTimeout(t);
  }, [open, query, activeType, phase]);

  // keep the highlighted option scrolled into view (only nudges when off-screen)
  useEffect(() => {
    if (!open) return;
    const el = optsRef.current?.querySelector(`[data-idx="${idx}"]`) as HTMLElement | null;
    el?.scrollIntoView({ block: "nearest" });
  }, [idx, open, phase, items.length]);

  const detect = (val: string, cursor: number) => {
    const upto = val.slice(0, cursor);
    const at = upto.lastIndexOf("@");
    if (at < 0) return null;
    if (at > 0 && !/\s/.test(val[at - 1])) return null;
    const q = upto.slice(at + 1);
    if (/\s/.test(q) || q.length > 40) return null;
    return { start: at, end: cursor, q };
  };

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value; const cursor = e.target.selectionStart ?? val.length;
    onChange(val);
    const m = detect(val, cursor);
    if (m) { rangeRef.current = { start: m.start, end: m.end }; setOpen(true); setIdx(0); setQuery(m.q); }
    else { setOpen(false); setActiveType(null); setQuery(""); setItems([]); }
  };

  const pickType = (t: string) => { setActiveType(t); setIdx(0); requestAnimationFrame(() => taRef.current?.focus()); };
  const backToTypes = () => { setActiveType(null); setQuery(""); setItems([]); setIdx(0); };

  const pickValue = (m: Mention) => {
    const r = rangeRef.current; if (!r) return;
    const before = value.slice(0, r.start); const after = value.slice(r.end);
    const insert = `"${m.label}" `;
    onChange(before + insert + after);
    setOpen(false); setActiveType(null); setQuery(""); setItems([]);
    requestAnimationFrame(() => { const pos = (before + insert).length; const ta = taRef.current; if (ta) { ta.focus(); ta.setSelectionRange(pos, pos); } });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter during IME composition belongs to the IME: Gboard's Hindi/Kannada
    // transliteration commits each word with Enter, which sent half-typed questions.
    const composing = e.nativeEvent.isComposing;
    if (open) {
      if (e.key === "ArrowDown" && listLen) { e.preventDefault(); kbRef.current = true; setIdx((i) => (i + 1) % listLen); return; }
      if (e.key === "ArrowUp" && listLen) { e.preventDefault(); kbRef.current = true; setIdx((i) => (i - 1 + listLen) % listLen); return; }
      if ((e.key === "Enter" && !composing) || e.key === "Tab") {
        e.preventDefault();
        if (listLen) { phase === "types" ? pickType(TYPES[Math.min(idx, TYPES.length - 1)]) : pickValue(items[Math.min(idx, items.length - 1)]); }
        return; // never submit while the picker is open
      }
      if (e.key === "Escape") { e.preventDefault(); activeType ? backToTypes() : setOpen(false); return; }
      if (e.key === "Backspace" && activeType && query === "") { backToTypes(); return; }
    }
    if (e.key === "Enter" && !e.shiftKey && !composing) { e.preventDefault(); onSubmit(); }
  };

  return (
    <div className="relative flex-1 min-w-0">
      {open && (
        <div onMouseMove={() => { kbRef.current = false; }} className="absolute left-0 bottom-full mb-2 z-30 overflow-hidden" style={{ width: "min(460px, 84vw)", background: T.surface, border: `1px solid ${T.line}`, borderRadius: T.r2, boxShadow: T.pop }}>
          {phase === "types" ? (
            <>
              <div className="px-3 py-1.5 text-[12px] font-semibold border-b" style={{ color: T.mut, borderColor: T.hair }}>What do you want to reference?</div>
              <div ref={optsRef} id={listId} role="listbox" aria-label="Reference type" className="py-1">
                {TYPES.map((t, i) => {
                  const meta = TYPE_META[t]; const Icon = meta.Icon;
                  return (
                    <button key={t} id={`${listId}-${i}`} role="option" aria-selected={i === idx} tabIndex={-1} data-idx={i} type="button" onMouseDown={(e) => { e.preventDefault(); pickType(t); }} onMouseEnter={() => { if (!kbRef.current) setIdx(i); }}
                      className="w-full flex items-center gap-3 px-3 py-2 text-left transition-colors" style={{ background: i === idx ? T.sunk : "transparent" }}>
                      <span className="w-7 h-7 rounded-control flex items-center justify-center flex-shrink-0" style={{ background: T.tile, color: T.ink2 }}><Icon size={15} aria-hidden="true" /></span>
                      <span className="flex-1 min-w-0"><span className="text-[13px] font-medium" style={{ color: T.ink }}>{meta.label}</span><span className="text-[12px] ml-2" style={{ color: T.mut }}>{meta.hint}</span></span>
                      <TbChevronRight size={14} style={{ color: T.faint }} aria-hidden="true" />
                    </button>
                  );
                })}
              </div>
              <div className="px-3 py-1.5 text-[12px] border-t" style={{ color: T.mut, borderColor: T.hair }}>…or just keep typing to search everything</div>
            </>
          ) : (
            <>
              <div className="flex items-center gap-2 px-2.5 py-1.5 border-b" style={{ borderColor: T.hair }}>
                {activeType ? (
                  <button type="button" aria-label="Back to reference types" onMouseDown={(e) => { e.preventDefault(); backToTypes(); }} className="w-6 h-6 rounded-control flex items-center justify-center" style={{ color: T.mut }}><TbChevronLeft size={15} /></button>
                ) : <TbSearch size={14} style={{ color: T.faint, marginLeft: 4 }} aria-hidden="true" />}
                <span className="text-[12px] font-semibold" style={{ color: T.ink2 }}>{activeType ? TYPE_META[activeType].label : "Search results"}</span>
                {query ? <span className="text-[12px]" style={{ color: T.mut }}>· “{query}”</span> : null}
                {loading ? <span className="ml-auto text-[12px]" style={{ color: T.mut }}>…</span> : items.length ? <span className="ml-auto text-[12px] tabular-nums" style={{ color: T.mut }}>{items.length}</span> : null}
              </div>
              <div ref={optsRef} id={listId} role="listbox" aria-label="Matches" className="max-h-[300px] overflow-y-auto py-1">
                {loading && !items.length ? (
                  <div className="px-3 py-3 text-[12px]" style={{ color: T.mut }}>Searching…</div>
                ) : !items.length ? (
                  <div className="px-3 py-3 text-[12px]" style={{ color: T.mut }}>No matches{query ? ` for “${query}”` : ""}.</div>
                ) : items.map((m, i) => {
                  const meta = TYPE_META[m.type] || TYPE_META.item; const Icon = meta.Icon;
                  return (
                    <button key={`${m.type}-${m.label}`} id={`${listId}-${i}`} role="option" aria-selected={i === idx} tabIndex={-1} data-idx={i} type="button" onMouseDown={(e) => { e.preventDefault(); pickValue(m); }} onMouseEnter={() => { if (!kbRef.current) setIdx(i); }}
                      className="w-full flex items-center gap-2.5 px-3 py-1.5 text-left transition-colors" style={{ background: i === idx ? T.sunk : "transparent" }}>
                      <span className="w-6 h-6 rounded-control flex items-center justify-center flex-shrink-0" style={{ background: T.tile, color: T.ink2 }}><Icon size={13} aria-hidden="true" /></span>
                      <span className="flex-1 min-w-0 truncate text-[13px]" style={{ color: T.ink }} title={m.label}>{m.label}</span>
                      {!activeType ? <span className="text-[12px] flex-shrink-0" style={{ color: T.mut }}>{TYPE_META[m.type]?.one ?? m.type}</span> : null}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}
      {/* 16px on phones: iOS Safari zooms the page into any field set smaller than that */}
      <textarea
        ref={taRef} value={value} onChange={handleChange} onKeyDown={handleKeyDown} rows={1} disabled={disabled}
        placeholder={placeholder} aria-label={ariaLabel} aria-autocomplete="list"
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open && listLen ? `${listId}-${Math.min(idx, listLen - 1)}` : undefined}
        className={`ai-ta block w-full resize-none bg-transparent px-3.5 pt-2.5 pb-1 text-[16px] ${variant === "page" ? "sm:text-[15px]" : "sm:text-[14.5px]"} outline-none leading-[1.55]`}
        style={{ color: T.ink, maxHeight: maxH }} />
      <GlobalStyle rules={`.ai-ta::placeholder { color: ${T.placeholder}; }`} />
    </div>
  );
}
