"use client";
// Simulated figures, said once and plainly (DESIGN.md "Badges and notes"): a "Simulated" chip on
// every simulated chart and tile, at full opacity, and one notice at the top of a simulated page
// saying what is real and what is modelled. Watch tones: watch-ink words on the watch tint
// (4.67:1).
import React from "react";
import { TbFlask } from "react-icons/tb";
import Badge from "./Badge";

/** The chip beside a simulated figure's title. */
export function SimulatedChip({ className = "" }: { className?: string }) {
  return <Badge tone="watch" icon={<TbFlask size={12} aria-hidden="true" />} className={className}>Simulated</Badge>;
}

/** The page's one notice: `children` says what is real and what is modelled. */
export default function SimulatedNotice({ children }: { children: React.ReactNode }) {
  return (
    <div role="note" className="flex gap-3 rounded-card border border-watch bg-watch-tint p-4 text-body text-ink">
      <TbFlask size={18} aria-hidden="true" className="mt-px flex-shrink-0 text-watch-ink" />
      <div className="min-w-0">
        <p className="font-semibold text-watch-ink">Simulated data</p>
        <div className="mt-0.5 max-w-prose text-ink-2 [text-wrap:pretty]">{children}</div>
      </div>
    </div>
  );
}
