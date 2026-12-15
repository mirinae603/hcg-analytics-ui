"use client";
// One Home card (DESIGN.md "Home"): a top-level screen as a KPI card in its own pastel family.
//   strip   — 40px in the family's wash: a 28px icon chip (the family fill, a 1px family-edge frame,
//             the menu's icon in ink, which every fill carries at 7:1 or more), the name (the card's link, stretched over the whole
//             card), ↗ in ink-2 (only ink sits on a pastel: DESIGN.md "The Ink On Pastel Rule").
//   figure  — the one figure (figure role, ink, tabular) with its period at the right end and its
//             label under it (home/figures); a calm skeleton while it loads; "—" with the screen's
//             purpose when it is missing. The AI Analyst asks "Ask a question" instead.
//   links   — its sub-screens as 24px chips, as many as the card has lines for in fit mode (the rest
//             fold into "+N more", which opens Find a screen on all of them); every one elsewhere.
//             A card with none says the screen's purpose there.
// On a short screen (600–759px tall, `fitshort:`) the same card is compact: a 32px strip, a 24px
// chip, 8px of padding (home/cards HOME_PX_SHORT), so Home still fits one screen.
// White, a 1px rule frame, card corners (10px), no shadow; hover turns the frame the family edge; focus on
// the name draws the accent ring round the whole card (the link's own outline is off, the card's
// drawn instead, so the ring is the card's shape). Magenta is the focus ring only.
import React, { useCallback, useId, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { TbArrowUpRight } from "react-icons/tb";
import { iconOf } from "@/layout/navIcons";
import { FIT_SHORT_MEDIA, useMediaQuery } from "@/hooks/useMinWidth";
import { HOME_PX, fitChips, linesIn, type HomeCard as Card } from "./cards";
import type { HomeFigure } from "./figures";

const CHIP = "inline-flex h-6 max-w-full flex-shrink-0 items-center rounded-control border px-2 text-meta whitespace-nowrap";
const CHIP_LINK = `${CHIP} relative z-[1] border-rule-strong bg-surface text-ink-2 transition-colors duration-[120ms] ease-hcg`
  + " hover:border-[var(--card-edge)] hover:bg-[var(--card-wash)] hover:text-ink"
  + " focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent";

function FigureBlock({ id, figure }: { id: string; figure: HomeFigure }) {
  if (figure.kind === "purpose") return null;
  if (figure.kind === "prompt") {
    return (
      <div id={id}>
        <p className="flex h-7 items-end text-title text-ink">Ask a question</p>
        <p className="mt-0.5 line-clamp-2 fitshort:line-clamp-1 text-body-sm text-sub">{figure.label}</p>
      </div>
    );
  }
  if (figure.status === "loading") {
    return (
      <div id={id} aria-busy="true">
        <span className="sr-only">Loading the figure</span>
        <div aria-hidden="true" className="h-7 w-28 rounded-mark bg-skeleton animate-pulse" />
        <div aria-hidden="true" className="mt-1.5 h-3 w-36 rounded-mark bg-skeleton animate-pulse" />
      </div>
    );
  }
  return (
    <div id={id}>
      <div className="flex items-baseline gap-3">
        <p className={`flex-shrink-0 whitespace-nowrap text-figure tnum ${figure.status === "none" ? "text-sub" : "text-ink"}`}>{figure.value}</p>
        {figure.period && <p className="ml-auto min-w-0 truncate text-meta text-sub tnum" title={figure.period}>{figure.period}</p>}
      </div>
      <p className="mt-0.5 truncate text-body-sm text-sub" title={figure.label}>{figure.label}</p>
    </div>
  );
}

/** The sub-screen chips; in fit mode only as many as the space below the figure holds, measured
 *  from an invisible copy of every chip so a resize or a late web font re-fits them. */
function Links({ card, fit, onMore }: { card: Card; fit: boolean; onMore: (name: string) => void }) {
  const { links, item } = card;
  const area = useRef<HTMLDivElement>(null);
  const measure = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(links.length);

  const refit = useCallback(() => {
    const a = area.current, m = measure.current;
    if (!a || !m) return;
    const kids = Array.from(m.children) as HTMLElement[];
    const more = kids.pop();
    const n = fitChips(kids.map((k) => k.offsetWidth), a.clientWidth, linesIn(a.clientHeight), HOME_PX.chipGap, more?.offsetWidth ?? 0);
    setShown(n);
  }, []);

  useLayoutEffect(() => {
    if (!fit) { setShown(links.length); return; }
    refit();
    const ro = new ResizeObserver(refit);
    if (area.current) ro.observe(area.current);
    if (measure.current) ro.observe(measure.current);
    return () => ro.disconnect();
  }, [fit, links.length, refit]);

  const hidden = links.length - shown;
  return (
    <div ref={area} className="relative min-h-0 flex-1 overflow-hidden">
      <ul role="list" aria-label={`${item.name} screens`} className="flex flex-wrap gap-1">
        {links.slice(0, shown).map((l) => (
          <li key={l.href} className="min-w-0 max-w-full">
            <Link href={l.href} title={l.title} className={CHIP_LINK}><span className="min-w-0 truncate">{l.name}</span></Link>
          </li>
        ))}
        {hidden > 0 && (
          <li>
            <button type="button" onClick={() => onMore(item.name)} aria-label={`Find all ${links.length} screens of ${item.name}`}
              className={`${CHIP_LINK} border-dashed text-sub`}>+{hidden} more</button>
          </li>
        )}
      </ul>
      {fit && (
        <div ref={measure} aria-hidden="true" className="pointer-events-none invisible absolute left-0 top-0 flex gap-1">
          {links.map((l) => <span key={l.href} className={`${CHIP} border-rule-strong`}>{l.name}</span>)}
          <span className={`${CHIP} border-rule-strong`}>+{links.length} more</span>
        </div>
      )}
    </div>
  );
}

export default function HomeCard({ card, figure, onMore }: { card: Card; figure: HomeFigure; onMore: (name: string) => void }) {
  const { item, tone, links } = card;
  const Icon = iconOf(item.icon);
  const figureId = useId().replace(/:/g, "") + "-figure";
  const fit = useMediaQuery(FIT_SHORT_MEDIA);
  // Say the purpose where the links would be, unless the figure's label already says it.
  const saysPurpose = figure.kind === "prompt" || (figure.kind === "figure" && figure.status === "none");
  const style = { "--card-fill": tone.fill, "--card-edge": tone.edge, "--card-wash": tone.wash } as React.CSSProperties;
  return (
    <article style={style}
      className={"relative flex h-full min-h-0 flex-col overflow-hidden rounded-card border border-rule bg-surface transition-colors duration-[120ms] ease-hcg hover:border-[var(--card-edge)]"
        + " has-[h3>a:focus-visible]:outline-2 has-[h3>a:focus-visible]:outline-offset-2 has-[h3>a:focus-visible]:outline-accent"}>
      <div className="flex h-10 flex-shrink-0 items-center gap-2.5 bg-[var(--card-wash)] px-3 fitshort:h-8">
        <span aria-hidden="true" className="flex h-7 w-7 fitshort:h-6 fitshort:w-6 flex-shrink-0 items-center justify-center rounded-mark border border-[var(--card-edge)] bg-[var(--card-fill)] text-ink">
          <Icon size={16} />
        </span>
        <h3 className="min-w-0 flex-1 truncate text-section text-ink">
          <Link href={item.href} aria-describedby={figure.kind === "purpose" ? undefined : figureId}
            className="[outline:none] after:absolute after:inset-0">
            {item.name}
          </Link>
        </h3>
        {item.adminOnly && <span className="flex-shrink-0 text-meta text-ink-2">Admins only</span>}
        <TbArrowUpRight size={16} aria-hidden="true" className="flex-shrink-0 text-ink-2" />
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-2 p-3 fitshort:gap-1 fitshort:py-2">
        <FigureBlock id={figureId} figure={figure} />
        {links.length > 0
          ? <Links card={card} fit={fit} onMore={onMore} />
          : !saysPurpose && item.title && <p className="line-clamp-2 fitshort:line-clamp-1 text-meta text-sub [text-wrap:pretty]">{item.title}</p>}
      </div>
    </article>
  );
}
