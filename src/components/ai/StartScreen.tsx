"use client";
// The empty chat: a centred greeting, "What would you like to know?", and the suggested
// questions. On a roomy full page the composer sits between the greeting and the
// suggestions, as ChatGPT opens (AiChat places the three; see chatLayout.composerPlacement);
// in the pop-up the suggestions are a short list above the composer.
import React from "react";
import type { IconType } from "react-icons";
import AnalystMark from "./AnalystMark";
import { starterLabel, type ChatVariant } from "./chatLayout";
import { T } from "./theme";

/** A suggested question: the question itself, a short title and line, and a glyph for the
 *  shape of the answer. */
export type Starter = { q: string; h: string; s: string; icon: IconType };

/** The staggered fade-in of the suggestions, in ms: the first one's delay and each next
 *  one's extra, on the full page's grid and in the list. */
const STAGGER = { grid: { first: 90, step: 40 }, list: { first: 60, step: 30 } } as const;

export function Greeting({ variant, heading }: { variant: ChatVariant; heading: string }) {
  return (
    // Two lines, the second greyed: the greeting names you, the question invites you.
    <div className="ai-fade text-center" style={{ animationDelay: "30ms" }}>
      <div className="flex justify-center mb-4"><AnalystMark size={variant === "page" ? 40 : 32} /></div>
      <h2 className="ai-c-h">{heading}</h2>
      <p className="ai-c-sub mt-1">What would you like to know?</p>
    </div>
  );
}

/** "grid": the full page's centred start, up to three across. "list": one column of rows,
 *  in the pop-up and on a full page too small to centre in. */
export function Starters({ starters, layout, onAsk }: { starters: Starter[]; layout: "grid" | "list"; onAsk: (q: string) => void }) {
  const grid = layout === "grid";
  const { first, step } = STAGGER[layout];
  return (
    <div className={`ai-start-col grid ${grid ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5" : "grid-cols-1 gap-1.5"}`}>
      {starters.map((sg, i) => {
        const Icon = sg.icon;
        return (
          <button key={sg.q} type="button" onClick={() => onAsk(sg.q)} title={sg.q} aria-label={starterLabel(sg.h, sg.q)}
            className={`ai-c-starter ai-fade flex gap-3 text-left ${grid ? "p-3 items-start" : "px-3 py-2.5 items-center"}`}
            style={{ animationDelay: `${first + i * step}ms` }}>
            <span aria-hidden="true" className={`${grid ? "w-7 h-7" : "w-[26px] h-[26px]"} flex-shrink-0 flex items-center justify-center`}
                  style={{ background: T.tile, borderRadius: 8, color: T.ink2 }}>
              <Icon size={15} />
            </span>
            <span className="min-w-0">
              <span className="ai-c-st block">{sg.h}</span>
              <span className="ai-c-ss block mt-0.5">{sg.s}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
