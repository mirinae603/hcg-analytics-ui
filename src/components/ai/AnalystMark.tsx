"use client";
// The AI Analyst's mark: a square charcoal tile (4px corners) with ascending square bars and one
// magenta dot, the brand in a precise detail (DESIGN.md "The Magenta Is Rare Rule"). Bars read as
// an analytics tool, where a sparkle reads as a stock AI logo.
import { T } from "./theme";

/** The bars' two lighter steps on the tile: the surface colour at part strength. */
const BAR_STEPS = [0.45, 0.75] as const;

export default function AnalystMark({ size = 40 }: { size?: number }) {
  const g = size * 0.52;
  return (
    <span aria-hidden="true" style={{ width: size, height: size, borderRadius: T.r, background: T.ink, display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
      <svg width={g} height={g} viewBox="0 0 24 24" fill="none">
        <rect x="3" y="13" width="4.4" height="8" fill={T.surface} fillOpacity={BAR_STEPS[0]} />
        <rect x="9.8" y="8" width="4.4" height="13" fill={T.surface} fillOpacity={BAR_STEPS[1]} />
        <rect x="16.6" y="3.5" width="4.4" height="17.5" fill={T.surface} />
        <circle cx="18.8" cy="3.4" r="2.1" fill={T.accent} />
      </svg>
    </span>
  );
}
