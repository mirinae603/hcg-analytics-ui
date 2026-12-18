"use client";
// "You are here" (DESIGN.md "App header"): the page's place in the menu at the header's right end,
// before the user's initials. The group's name in sub, the parents as links (sub, ink and
// underlined on hover), the page itself in ink 600 with aria-current. At most half the header
// row: past that the middle crumbs fold to "…", then the group's words go (sidebarNav fitCrumbs).
// The parent crumbs are the desktop's way back; a phone keeps its icon Back and the PageBar's <h1>.
import React from "react";
import Link from "next/link";
import { TbChevronRight } from "react-icons/tb";
import { useWidth } from "@/components/portfolio/ledger/minis";
import { textW } from "@/components/portfolio/ledger/scale";
import { fitCrumbs, type Crumb } from "./sidebarNav";

/** The crumbs' size (body-sm, 13px); a current one is semibold, so a touch wider. */
const CRUMB_FS = 13;
const measure = (label: string) => textW(label, CRUMB_FS) * 1.04;

export default function PageTrail({ crumbs, className = "" }: { crumbs: Crumb[]; className?: string }) {
  const [ref, width] = useWidth<HTMLElement>(480);
  const shown = fitCrumbs(crumbs, width, measure);
  if (!crumbs.length) return null;
  return (
    <nav ref={ref} aria-label="You are here" className={`min-w-0 ${className}`}>
      <ol className="flex min-w-0 items-center justify-end gap-1 text-body-sm">
        {shown.map((c, i) => (
          <li key={`${i}-${c.label}`} className="flex min-w-0 items-center gap-1">
            {i > 0 && <TbChevronRight size={12} aria-hidden="true" className="flex-shrink-0 text-faint" />}
            {c.current ? (
              <span aria-current="page" className="truncate font-semibold text-ink">{c.label}</span>
            ) : c.href ? (
              <Link href={c.href} className="truncate rounded-mark text-sub underline-offset-2 hover:text-ink hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">{c.label}</Link>
            ) : (
              <span className="truncate whitespace-nowrap text-sub" aria-hidden={c.label === "…" || undefined}>{c.label}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
