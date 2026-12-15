"use client";
// What every modal panel does (the detail drawer, the phone filter sheet): it stays mounted while
// it slides out; focus moves into it on open, Tab and Shift+Tab stay inside it, Esc closes it, and
// focus returns to whatever opened it; the page behind stops scrolling (padded by exactly the
// scrollbar it hid, so nothing shifts).
import { useEffect, useRef, useState } from "react";

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

export function useModalDialog<T extends HTMLElement>({ open, onClose, slideMs, onGone }: {
  open: boolean;
  onClose: () => void;
  /** How long it takes to slide out: it unmounts after. */
  slideMs: number;
  /** Called once it has slid out and unmounted. */
  onGone?: () => void;
}) {
  // Mounted while open or sliding out; `shown` drives the slide.
  const [mounted, setMounted] = useState(open);
  const [shown, setShown] = useState(false);
  const panelRef = useRef<T>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const latest = useRef({ onClose, onGone });
  useEffect(() => { latest.current = { onClose, onGone }; });

  useEffect(() => {
    if (open) {
      if (document.activeElement instanceof HTMLElement && document.activeElement !== document.body) {
        openerRef.current = document.activeElement;
      }
      setMounted(true);
      // setTimeout, not requestAnimationFrame: rAF does not fire in a background tab.
      const id = setTimeout(() => setShown(true), 20);
      return () => clearTimeout(id);
    }
    setShown(false);
    const id = setTimeout(() => { setMounted(false); latest.current.onGone?.(); }, slideMs);
    return () => clearTimeout(id);
  }, [open, slideMs]);

  // Focus in on mount; back to the opener once the panel is gone.
  useEffect(() => {
    if (mounted) {
      panelRef.current?.focus({ preventScroll: true });
      return;
    }
    const opener = openerRef.current;
    openerRef.current = null;
    if (opener && document.contains(opener)) opener.focus({ preventScroll: true });
  }, [mounted]);

  // Page scroll lock. Hiding a classic scrollbar widens the page; pad by exactly the width it
  // gained (measured, so overlay scrollbars and phones get no padding at all).
  useEffect(() => {
    if (!mounted) return;
    const b = document.body;
    const prev = { overflow: b.style.overflow, paddingRight: b.style.paddingRight };
    const before = b.clientWidth;
    const pad = parseFloat(getComputedStyle(b).paddingRight) || 0;
    b.style.overflow = "hidden";
    const gained = b.clientWidth - before;
    if (gained > 0) b.style.paddingRight = `${pad + gained}px`;
    return () => { b.style.overflow = prev.overflow; b.style.paddingRight = prev.paddingRight; };
  }, [mounted]);

  // Esc closes; Tab and Shift+Tab cycle inside the panel.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      const panel = panelRef.current;
      // An Escape a control inside already handled (a chip's open panel) is not the panel's.
      if (e.key === "Escape") { if (!e.defaultPrevented) { e.preventDefault(); latest.current.onClose(); } return; }
      if (e.key !== "Tab" || !panel) return;
      const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.getClientRects().length > 0);
      if (!items.length) { e.preventDefault(); panel.focus(); return; }
      const first = items[0], last = items[items.length - 1], at = document.activeElement;
      if (e.shiftKey && (at === first || at === panel || !panel.contains(at))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (at === last || !panel.contains(at))) { e.preventDefault(); first.focus(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return { mounted, shown, panelRef };
}
