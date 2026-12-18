"use client";
// The badge (DESIGN.md "Badges and notes"): a word on a wash of its tone, 2px corners, meta type.
// good, watch and bad say a state ("Approved", "Pending", "Rejected"); neutral a plain label
// ("Member"). The word carries the meaning and an icon may lead it, so colour is never the only
// signal. Each pair passes 4.5:1 (tests/dashboard/designTokens).
import React from "react";

export type BadgeTone = "good" | "watch" | "bad" | "neutral";

const TONE: Record<BadgeTone, string> = {
  good: "bg-good-tint text-good",
  watch: "bg-watch-tint text-watch-ink",
  bad: "bg-bad-tint text-bad-ink",
  neutral: "bg-surface-tint text-sub",
};

export default function Badge({ tone = "neutral", icon, className = "", children }: {
  tone?: BadgeTone;
  /** A leading glyph, 12px, aria-hidden. */
  icon?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-mark px-2 py-0.5 text-meta font-semibold ${TONE[tone]} ${className}`}>
      {icon}
      {children}
    </span>
  );
}
