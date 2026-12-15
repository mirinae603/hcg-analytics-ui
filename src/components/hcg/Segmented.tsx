"use client";
// One segmented control for every either/or on a screen (DESIGN.md "Segmented control"): Value ↔
// Quantity, a drawer's Pills, a measure switch. White, framed by a 1px rule-strong line with 4px
// corners, the options split by the same line; the chosen option on the accent tint in accent-deep
// semibold (5.41:1). No track, no raised pill, no shadow. A radio group: Tab lands on the chosen option, the arrow keys
// (and Home / End) move the choice (./roving), each option says whether it is checked. Every
// option keeps a 24px hit area (32px on a touch screen). `size="sm"` is the compact one for a
// panel's own header (26px, meta words), still with 24px targets: never a smaller private copy.
import React, { useRef } from "react";
import { rovingIndex } from "./roving";

export type SegmentOption<T extends string> = { key: T; label: string; title?: string };
export type SegmentSize = "md" | "sm";

/** The control's height and the options' words and padding, by size. A 24px option in the 26px
 *  frame keeps a 24px hit area (32px on a touch screen through the ::before). */
const SIZE: Record<SegmentSize, { track: string; option: string }> = {
  md: { track: "h-8", option: "px-3 text-body-sm" },
  sm: { track: "h-[26px]", option: "px-2 text-meta" },
};

export default function Segmented<T extends string>({
  label, value, options, onChange, disabled = false, describedBy, size = "md", className = "",
}: {
  /** The group's accessible name: "Show figures as". */
  label: string;
  value: T;
  options: readonly SegmentOption<T>[];
  onChange: (v: T) => void;
  disabled?: boolean;
  /** The id of a note that explains the choice. */
  describedBy?: string;
  /** md (32px) by default; sm (26px, 12px words) in a panel's header. */
  size?: SegmentSize;
  className?: string;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const at = Math.max(0, options.findIndex((o) => o.key === value));

  const pick = (i: number) => {
    const o = options[i];
    if (!o) return;
    if (o.key !== value) onChange(o.key);
    refs.current[i]?.focus();
  };
  const onKeyDown = (e: React.KeyboardEvent, i: number) => {
    const j = rovingIndex(e.key, i, options.length);
    if (j == null) return;
    e.preventDefault();
    pick(j);
  };

  return (
    <div role="radiogroup" aria-label={label} aria-describedby={describedBy} aria-disabled={disabled || undefined}
      className={`inline-flex ${SIZE[size].track} flex-shrink-0 items-stretch divide-x divide-rule-strong overflow-hidden rounded-control border border-rule-strong bg-surface ${disabled ? "opacity-60" : ""} ${className}`}>
      {options.map((o, i) => {
        const on = i === at;
        return (
          <button key={o.key} ref={(el) => { refs.current[i] = el; }} type="button" role="radio" aria-checked={on}
            tabIndex={on ? 0 : -1} disabled={disabled} title={o.title}
            onClick={() => pick(i)} onKeyDown={(e) => onKeyDown(e, i)}
            className={`relative min-w-6 whitespace-nowrap ${SIZE[size].option} transition-[background-color,color] duration-[180ms] ease-hcg
              before:absolute before:inset-x-0 before:inset-y-0 before:content-[''] pointer-coarse:before:-inset-y-1
              focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed
              ${on ? "bg-accent-tint font-semibold text-accent-deep" : "bg-surface font-medium text-sub hover:text-ink"}`}>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
