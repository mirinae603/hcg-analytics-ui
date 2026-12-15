"use client";
// A small popover anchored to the button that opens it (DESIGN.md "Info popover"): what a page or
// a figure measures, or why a filter is locked. It opens on a click or a tap (never on hover
// alone, so keyboard and touch readers get it too); Esc closes it and gives the focus back to its
// button, a click outside or a scroll or resize closes it. It renders in a portal on <body>, so a
// row that scrolls sideways cannot clip it.
//
//   AnchoredPopover — the floating part, for a control that is its own button (the locked chip).
//   InfoPopover     — the (i) button and its popover together.
import React, { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { TbInfoCircle } from "react-icons/tb";

/** The widest a popover gets; it keeps 8px off the screen's edges. */
const POP_W = 320;
const EDGE = 8;

export type Anchor = { top: number; left: number; width: number };

/** Where a popover under `el` goes: 6px below it, left-aligned with it, kept on the screen. */
export function anchorOf(el: HTMLElement): Anchor {
  const r = el.getBoundingClientRect();
  const width = Math.min(POP_W, window.innerWidth - 2 * EDGE);
  return { top: r.bottom + 6, left: Math.max(EDGE, Math.min(r.left, window.innerWidth - width - EDGE)), width };
}

export function AnchoredPopover({ id, at, opener, onClose, role = "note", label, children }: {
  id: string;
  /** Where it opens (anchorOf the opener), or null when closed. */
  at: Anchor | null;
  /** The button that opened it: a click on it is not "outside", and Esc returns the focus there. */
  opener: React.RefObject<HTMLElement | null>;
  onClose: () => void;
  role?: "note" | "dialog";
  label?: string;
  children: React.ReactNode;
}) {
  const pop = useRef<HTMLDivElement>(null);
  const open = at != null;
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; });

  useEffect(() => {
    if (!open) return;
    const close = () => onCloseRef.current();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { close(); opener.current?.focus(); } };
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!pop.current?.contains(t) && !opener.current?.contains(t)) close();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("resize", close);
    window.addEventListener("scroll", close, true);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", close, true);
    };
  }, [open, opener]);

  if (!at || typeof document === "undefined") return null;
  return createPortal(
    <div ref={pop} id={id} role={role} aria-label={label}
      className="fixed z-[70] rounded-control border border-rule bg-surface px-3.5 py-2.5 text-body text-ink shadow-overlay [text-wrap:pretty]"
      style={{ top: at.top, left: at.left, width: at.width }}>
      {children}
    </div>,
    document.body,
  );
}

/** Open/close state for a popover anchored to `ref`. */
export function useAnchored<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [at, setAt] = useState<Anchor | null>(null);
  return {
    ref,
    at,
    open: at != null,
    toggle: () => setAt((cur) => (cur || !ref.current ? null : anchorOf(ref.current))),
    close: () => setAt(null),
  };
}

/** The (i): a 24px mark in a 32px hit area (`sm`, inside a bar or a panel header) or a 32px
 *  button (`md`), opening `children` in a popover. */
export function InfoPopover({ topic, size = "sm", className = "", children }: {
  /** What it explains, for its accessible name: "About Formulary compliance". */
  topic: string;
  size?: "sm" | "md";
  className?: string;
  children: React.ReactNode;
}) {
  const id = useId();
  const pop = useAnchored<HTMLButtonElement>();
  return (
    <>
      <button ref={pop.ref} type="button" onClick={pop.toggle} aria-expanded={pop.open} aria-controls={pop.open ? id : undefined}
        aria-label={`About ${topic}`}
        className={`relative inline-flex flex-shrink-0 items-center justify-center rounded-control text-sub transition-colors duration-[120ms] ease-hcg hover:bg-surface-tint hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent ${size === "sm" ? "w-6 h-6 before:absolute before:-inset-1 before:content-['']" : "w-8 h-8"} ${className}`}>
        <TbInfoCircle size={size === "sm" ? 16 : 18} aria-hidden="true" />
      </button>
      <AnchoredPopover id={id} at={pop.at} opener={pop.ref} onClose={pop.close}>{children}</AnchoredPopover>
    </>
  );
}
