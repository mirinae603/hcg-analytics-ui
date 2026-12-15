"use client";
// "Export" with its two choices, Excel and PDF: on each answer's action row, in the full
// page's header and in the pop-up's header.
//
// A disclosure, not an ARIA menu: the trigger says whether the list is open and which list
// it controls, and the list is two plain buttons in tab order. role="menu" would promise
// arrow-key handling that this does not have.
//
// It closes on a pick, on a press anywhere outside it, and on Esc wherever the focus is
// (bindMenuDismiss in chatLayout.ts). The Esc is marked used, so the same key press does not
// also end a running voice conversation; focus goes back to the trigger. It used to close
// from a window click listener and stop its own clicks from bubbling, which also stopped a
// second open menu from hearing the click that should have closed it.
import React, { useEffect, useId, useRef, useState } from "react";
import { TbChevronDown, TbDownload, TbFileSpreadsheet, TbFileTypePdf } from "react-icons/tb";
import { T } from "./theme";
import { bindMenuDismiss } from "./chatLayout";

/** Where the list opens, relative to its trigger. */
const PLACEMENT = {
  "down-end": "right-0 top-full mt-1.5",
  "up-end": "right-0 bottom-full mb-1.5",
  "up-start": "left-0 bottom-full mb-1.5",
} as const;

/** The list is never narrower than its two labels with their icons. */
const LIST_MIN_W = 156;

export default function ExportMenu({ label, onExcel, onPdf, trigger, placement }: {
  /** What is exported, as the trigger's accessible name ("Export this answer"). */
  label: string;
  onExcel: () => void;
  onPdf: () => void;
  /** "pill": a bordered button reading Export (the word from sm up). "icon": a 32px icon
   *  button on an answer's action row. "header": the same, styled as a header button. */
  trigger: "pill" | "icon" | "header";
  placement: keyof typeof PLACEMENT;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listId = useId();

  useEffect(() => {
    if (!open) return;
    return bindMenuDismiss(window, {
      inside: (node) => !!rootRef.current?.contains(node as Node | null),
      close: (refocus) => {
        setOpen(false);
        if (refocus) triggerRef.current?.focus({ preventScroll: true });
      },
    });
  }, [open]);

  const pick = (fn: () => void) => () => { setOpen(false); fn(); };

  return (
    <div ref={rootRef} className="relative inline-flex">
      <button ref={triggerRef} type="button" onClick={() => setOpen((v) => !v)}
        aria-expanded={open} aria-controls={listId} aria-label={label} title={label}
        className={trigger === "pill"
          ? "ai-tool ai-c-ctl inline-flex items-center justify-center gap-1.5 h-8 w-8 sm:w-auto sm:px-2.5"
          : `${trigger === "header" ? "ai-h-icon" : "ai-c-icon"} w-8 h-8 inline-flex items-center justify-center flex-shrink-0`}
        style={trigger === "pill" ? { border: `1px solid ${T.lineStrong}`, borderRadius: T.r, color: T.ink2 } : undefined}>
        <TbDownload size={trigger === "pill" ? 14 : 16} aria-hidden="true" />
        {trigger === "pill" ? <><span className="hidden sm:inline">Export</span><TbChevronDown size={11} className="hidden sm:inline" aria-hidden="true" /></> : null}
      </button>
      {open && (
        <div id={listId} className={`ai-pop absolute z-30 overflow-hidden p-1 ${PLACEMENT[placement]}`}
             style={{ background: T.surface, boxShadow: T.pop, border: `1px solid ${T.line}`, borderRadius: T.r2, minWidth: LIST_MIN_W }}>
          <button type="button" onClick={pick(onExcel)} className="ai-item w-full flex items-center gap-2.5 px-2.5 min-h-9 text-[13px] text-left" style={{ color: T.ink2, borderRadius: T.r }}>
            <TbFileSpreadsheet size={15} style={{ color: T.good }} aria-hidden="true" /> Excel (.xlsx)
          </button>
          <button type="button" onClick={pick(onPdf)} className="ai-item w-full flex items-center gap-2.5 px-2.5 min-h-9 text-[13px] text-left" style={{ color: T.ink2, borderRadius: T.r }}>
            <TbFileTypePdf size={15} style={{ color: T.bad }} aria-hidden="true" /> PDF (.pdf)
          </button>
        </div>
      )}
    </div>
  );
}
