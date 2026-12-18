"use client";
// The detail drawer a KPI card opens: HCG's "click a card, see the detailed summary". A
// right-hand sheet on a desktop, a full-screen sheet on a phone. Its header repeats the card's
// figure, what it is compared with, its source and the filters it was computed under; below
// it, the same tabs on every card (Summary · Trend · Breakdown · Method), or one view alone (the
// table drills, formulary/parts SlideOver). Only the open tab renders, so a tab that fetches does
// so when first viewed. A square white panel with a 1px rule on its left edge and the one overlay
// shadow, over a flat scrim (no blur): a charcoal figure, the open tab over the accent underline,
// the filters as squared neutral badges.
//
// Dialog behaviour (hooks/useModalDialog): it renders in a portal on <body> (a card's entrance
// animation leaves a transform on its ancestors, which would trap a fixed panel inside them); the
// page behind stops scrolling; focus moves into the panel, Tab stays inside it, Esc / the scrim /
// the close button close it, and focus returns to whatever opened it.
import React, { useId, useState } from "react";
import { createPortal } from "react-dom";
import { TbX } from "react-icons/tb";
import Tabs, { tabId } from "@/components/hcg/Tabs";
import { useModalDialog } from "@/hooks/useModalDialog";
import { DURATION } from "@/styles/tokens";
import { DeltaChip, SourceBadge, StatusChip, type DeltaProps } from "./KpiCard";
import { Swatch } from "./charts";
import type { SourceOf, Status } from "./status";

export type DrawerTab = { key: string; label: string; render: () => React.ReactNode; hidden?: boolean };
export type DrawerFilter = { label: string; value: string };
export type DrawerKpi = { value: string; comparator?: string; delta?: DeltaProps; status?: Status };

/** A card's drawer state: open, and the tab it opens on (the card opens its first tab, the
 *  (i) opens Method). The tab is kept while the drawer slides shut, so its content does not
 *  change under the animation. */
export type DrawerCtl = { open: boolean; tab?: string; show: (tab?: string) => void; close: () => void };

export function useDrawer(): DrawerCtl {
  const [s, setS] = useState<{ open: boolean; tab?: string }>({ open: false });
  return {
    ...s,
    show: (tab) => setS({ open: true, tab }),
    close: () => setS((p) => ({ ...p, open: false })),
  };
}

export default function DetailDrawer({
  open, onClose, eyebrow, title, sub, kpi, source, asOf, filters, tabs, initialTab, size = "md",
}: {
  open: boolean;
  onClose: () => void;
  /** What the drawer belongs to, muted under the title: "Formulary compliance · Overview". (Once an
   *  eyebrow over the title; the prop keeps its name so every drawer's call stands.) */
  eyebrow: string;
  title: React.ReactNode;
  /** A line under that: the row's own figures. */
  sub?: React.ReactNode;
  kpi?: DrawerKpi;
  /** Where the figure comes from; a SourceSpec gives its badge the section's own words. */
  source?: SourceOf;
  asOf?: string | null;
  /** The filters the figure was computed under, shown read-only. */
  filters?: DrawerFilter[];
  tabs: DrawerTab[];
  initialTab?: string;
  /** 'wide' for tables with many columns. */
  size?: "md" | "wide";
}) {
  const uid = useId().replace(/:/g, "");
  const visible = tabs.filter((t) => !t.hidden);
  const [picked, setPicked] = useState<string | null>(null);
  const fallback = initialTab && visible.some((t) => t.key === initialTab) ? initialTab : visible[0]?.key;
  const active = picked && visible.some((t) => t.key === picked) ? picked : fallback;
  const current = visible.find((t) => t.key === active);
  const { mounted, shown, panelRef } = useModalDialog<HTMLDivElement>({ open, onClose, slideMs: DURATION.drawer, onGone: () => setPicked(null) });

  if (!mounted || typeof document === "undefined") return null;

  return createPortal(
    <>
      <div aria-hidden="true" onClick={onClose}
        className={`fixed inset-0 z-[60] bg-scrim transition-opacity duration-300 ease-hcg ${shown ? "opacity-100" : "opacity-0"}`} />
      <div ref={panelRef} role="dialog" aria-modal="true" aria-labelledby={`${uid}-title`} tabIndex={-1}
        className={[
          "fixed inset-0 z-[61] flex flex-col bg-surface outline-none",
          "sm:inset-y-0 sm:left-auto sm:right-0 sm:border-l sm:border-rule sm:shadow-overlay",
          size === "wide" ? "sm:w-[min(1120px,96vw)]" : "sm:w-[min(880px,96vw)]",
          "transition-transform duration-300 ease-hcg",
          shown ? "translate-y-0 sm:translate-x-0" : "translate-y-full sm:translate-y-0 sm:translate-x-full",
        ].join(" ")}>
        <div className="border-b border-rule px-5 pb-4 pt-5 md:px-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 id={`${uid}-title`} className="text-title text-ink [text-wrap:balance]">{title}</h2>
              <p className="mt-0.5 text-meta text-sub">{eyebrow}</p>
              {sub && <div className="mt-1 text-body-sm text-sub tnum">{sub}</div>}
            </div>
            <button type="button" onClick={onClose} aria-label="Close details"
              className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-control text-sub transition-colors duration-[120ms] ease-hcg hover:bg-surface-tint hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
              <TbX size={19} aria-hidden="true" />
            </button>
          </div>
          {kpi && (
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
              <span className="text-figure text-ink tnum">{kpi.value}</span>
              {kpi.comparator && <span className="text-body-sm text-sub tnum">{kpi.comparator}</span>}
              {kpi.status && <StatusChip status={kpi.status} />}
              {kpi.delta && <DeltaChip {...kpi.delta} />}
            </div>
          )}
          {(source || filters?.length) && (
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
              {source && <SourceBadge source={source} asOf={asOf} />}
              {filters?.map((f) => (
                <span key={f.label} className="whitespace-nowrap rounded-mark bg-surface-tint px-2 py-[3px] text-meta text-sub">
                  {f.label}: <b className="font-semibold text-ink">{f.value}</b>
                </span>
              ))}
            </div>
          )}
        </div>
        {visible.length > 1 && (
          <Tabs label="Detail views" tabs={visible} active={active ?? ""} onTab={setPicked} idBase={uid} panelId={`${uid}-panel`}
            className="no-scrollbar h-11 flex-shrink-0 gap-1 overflow-x-auto border-b border-rule px-3" />
        )}
        <div role={visible.length > 1 ? "tabpanel" : undefined} id={`${uid}-panel`}
          aria-labelledby={visible.length > 1 && active ? tabId(uid, active) : undefined}
          className="scroll-inner flex-1 overflow-y-auto px-5 py-5 md:px-6">
          {current?.render()}
        </div>
      </div>
    </>,
    document.body,
  );
}

/** A titled block inside a drawer tab: the drawer's equivalent of a card's Head. */
export function DrawerSection({ title, note, children }: { title: string; note?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="mb-7 last:mb-0">
      <h3 className="text-section text-ink">{title}</h3>
      {note && <p className="mt-1 text-meta text-sub [text-wrap:pretty]">{note}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

/** One of a drawer's key figures, already formatted (exact rupees in a drawer). `color` puts the
 *  legend key of the chart series it is beside the label; `hatched` for a figure outside a ratio. */
export type KeyFigure = { label: string; value: string; note?: string; color?: string; hatched?: boolean };

/** A drawer's "Key figures": each one's label, exact value and what it is, two to a row. */
export function KeyFigures({ figures }: { figures: KeyFigure[] }) {
  return (
    <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
      {figures.map((f) => (
        <div key={f.label} className="min-w-0 border-t border-line pt-2">
          <dt className="flex items-center gap-1.5">
            {f.color && <Swatch color={f.color} hatched={f.hatched} />}
            <span className="text-meta font-semibold text-sub">{f.label}</span>
          </dt>
          <dd className="mt-1 text-[18px] font-semibold leading-6 text-ink tnum">{f.value}</dd>
          {f.note && <dd className="text-meta text-sub">{f.note}</dd>}
        </div>
      ))}
    </dl>
  );
}
