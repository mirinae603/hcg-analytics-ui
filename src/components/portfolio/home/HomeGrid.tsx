"use client";
// Home's cards on one screen (DESIGN.md "Home"): the menu's groups, each under its name, each
// top-level screen a KPI card (home/HomeCard). Presentational: the cards (home/cards homeGroups)
// and each card's figure come in as props, so a test or a preview can draw it with an invented menu.
//
// In fit mode (globals.css `fit:`, 1280px wide and, on Home, 600px tall and up: PageFrame
// `fitShort`; 8px gaps below 760px, `fitshort:`) it is one 12-column grid exactly the height
// PageFrame leaves: a label row before each group, then the group's rows of at most four cards,
// every card row one share of the height (home/cards homeLayout), so the page never scrolls. The
// groups' <section> and list are `display: contents` there, so the cards are the grid's own items
// and the headings and list semantics stay. Below fit size the groups stack, their cards in one
// column (two from 640px, three from 1024px) at their natural height, and the page scrolls, with
// room at the foot for the AI launcher.
import React, { useId, useMemo } from "react";
import HomeCard from "./HomeCard";
import { homeLayout, type HomeGroup } from "./cards";
import type { HomeFigure } from "./figures";

export default function HomeGrid({ groups, figureOf, onMore }: {
  groups: HomeGroup[];
  /** The figure of the card for an href. */
  figureOf: (href: string, purpose: string | undefined) => HomeFigure;
  /** A card's "+N more": find all its screens. */
  onMore: (name: string) => void;
}) {
  const idBase = useId().replace(/:/g, "");
  const layout = useMemo(() => homeLayout(groups.map((g) => g.cards.length)), [groups]);
  return (
    <div style={{ "--home-rows": layout.rows } as React.CSSProperties}
      className="flex flex-col gap-6 pb-[72px] fit:grid fit:h-full fit:grid-cols-12 fit:gap-3 fitshort:gap-2 fit:pb-0 fit:[grid-template-rows:var(--home-rows)]">
      {groups.map((g, gi) => (
        <section key={g.key} aria-labelledby={`${idBase}-${g.key}`} className="fit:contents">
          <h2 id={`${idBase}-${g.key}`} className={`text-meta font-semibold text-sub fit:col-span-12 fit:self-end ${gi > 0 ? "fit:mt-3 fitshort:mt-2" : ""}`}>{g.label}</h2>
          <ul role="list" className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 fit:contents">
            {g.cards.map((c, i) => (
              <li key={c.item.href} style={{ "--span": layout.spans[gi][i] } as React.CSSProperties}
                className="min-w-0 fit:min-h-0 fit:[grid-column:span_var(--span)]">
                <HomeCard card={c} figure={figureOf(c.item.href, c.item.title)} onMore={onMore} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
