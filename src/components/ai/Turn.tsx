"use client";
// ONE TURN of the conversation, laid out the way ChatGPT and Claude lay one out, in HCG's look
// (DESIGN.md "AI chat: thread and answer blocks"):
//
//   the question, in a neutral bubble on the right;
//   the answer as prose: its lead sentence a touch darker, key figures above it for a one-row
//   result, real bullets and numbers, headings a clear step up;
//   ONE evidence card under it: what it shows and covers, a Chart | Table switch and the tools
//   in its head; the chart, or the table's first 8 rows, in its body; the sources line in its
//   foot ("Figures checked · 2 queries · Top 50 of 214 rows · Sources"). Without evidence, the
//   sources line sits under the prose;
//   a small action row: Copy answer, Regenerate, Export;
//   the follow-up questions as a short list, under the latest answer only.
//
// The pieces are declared here at module scope, never inside AiChat's render: a component
// defined inside a render is a new component every frame, and React would remount it —
// throwing away an open Sources panel and an Export menu mid-click.
//
// Loaded only with AiChat, which the pop-up and the /ai page both load on demand: this file
// brings react-markdown and, through PlotlyChart, Plotly.
import React, { useEffect, useId, useRef, useState } from "react";
import dynamic from "next/dynamic";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  TbShieldCheck, TbChevronDown, TbDownload, TbCopy, TbCheck, TbRefresh, TbAlertTriangle,
  TbX, TbShare, TbCornerDownRight, TbPhoto,
} from "react-icons/tb";
import type { AiMsg, AiPageContext } from "@/context/AiChatContext";
// Formatting, labelling, units and the Plant→Hospital rule live in ONE place, shared with the
// copies and the PDF/Excel export, so the screen and a pasted or exported table agree.
import { cellText, codeColumn, hospitalise, humanLabel, tableLayout } from "@/lib/aiFormat";
import { copyAnswer, copyTable, downloadTableCsv, shareTable, canShareFiles } from "@/lib/aiExport";
import Segmented from "@/components/hcg/Segmented";
import Notice from "@/components/hcg/Notice";
import ExportMenu from "./ExportMenu";
import { inlineCode, rehypeNumericCells } from "./answerMarkdown";
import { hatchFill } from "@/components/portfolio/ledger/kit";
import { FAMILY } from "@/styles/tokens";
import { dataBars, figureSlotCh, keyFigureColours, keyFigures, leadMeasure, LEFT_KINDS, type KeyFigure } from "./answerColours";
import {
  coversLine, ctxLine, evidenceViews, narrowColumns, partialNotice, rowsShown, showFollowUps, sourcesLine, stamp,
  TABLE_PREVIEW_ROWS,
} from "./chatLayout";
import { T, EASE } from "./theme";

const PlotlyChart = dynamic(() => import("./PlotlyChart"), { ssr: false });

type AiTable = NonNullable<AiMsg["table"]>;
type AiFigure = NonNullable<AiMsg["figure"]>;

/** How long "Copied" / "Not copied" shows before a button goes back to itself. */
const FLASH_MS = 1500;
/** An opened table scrolls inside the card past this height; its header stays put. */
const TABLE_MAX_H = 440;
/** A data bar's end cap in its family's edge (px), as the dashboards' horizontal bars. */
const BAR_CAP = 2;
/** Below this card width a table puts its name and code in one pinned column, the figure next. */
const NARROW_TABLE_PX = 600;

/** A turn: the question and everything the assistant produced for it. The transcript arrives
 *  as separate messages (question, answer text, chart, table) and used to render as separate
 *  stacked blocks; a turn is one unit of work and reads as one. */
export type TurnBlock = {
  qid: string; question: string;
  /** When the question was asked, ms epoch. */
  at?: number;
  /** The page it was asked from, while the turn is live. */
  ctx?: AiPageContext;
  /** ALL the turn's text messages, in order. A turn routinely produces more than one —
   *  the streamed prose and then a separate `present()` payload — and the second is
   *  sometimes empty. Keeping only the last one (`cur.text = m`) therefore blanked whole
   *  answers whose text had arrived perfectly well in the first. */
  texts: AiMsg[];
  figures: AiMsg[]; tables: AiMsg[];
};

/** Whether `ref`'s box is narrower than `px`, kept current as it is resized. */
function useNarrowBox(ref: React.RefObject<HTMLElement | null>, px: number): boolean {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Measured at once, so the first paint is already the right layout, then kept current.
    setNarrow(el.getBoundingClientRect().width < px);
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => setNarrow(e.contentRect.width < px));
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, px]);
  return narrow;
}

/** A button's short-lived "done" state: set it, and it clears itself after FLASH_MS. */
function useFlash<S>(): [S | null, (s: S) => void] {
  const [state, setState] = useState<S | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const flash = (s: S) => {
    setState(s);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setState(null), FLASH_MS);
  };
  return [state, flash];
}

/** A 32px round tool in the evidence card's head or the action row. */
const TOOL = "ai-c-icon w-8 h-8 inline-flex items-center justify-center flex-shrink-0";

// ── The table ──────────────────────────────────────────────────────────────────

// Memoised: while an answer streams the thread re-renders every animation frame, and every
// earlier turn's 50-row table was re-formatted cell by cell each time. Unchanged messages keep
// their object identity, so this skips cheaply.
const TableView = React.memo(function TableView({ table, narrow }: { table: AiTable; narrow: boolean }) {
  const [all, setAll] = useState(false);
  const [more, setMore] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  // The code column first, as the copies and exports have it (aiFormat.codeFirst), one unit per
  // money column, named in its header (aiFormat.tableLayout).
  const l = tableLayout(table);
  // A data bar behind every money or count column, each in its own family (answerColours).
  const bars = dataBars(l.cols, l.rows, l.kinds);
  // Each barred column's figure slot, from all its rows, so "Show all" never moves the bars.
  const slots = bars.map((b, i) => (b ? figureSlotCh(l.rows.map((r) => cellText(l, r, i))) : 0));
  const measureAt = leadMeasure(bars, l.kinds);
  // On a narrow card: the name with its code under it, pinned, then the figure asked for.
  const order = narrow ? narrowColumns({ kinds: l.kinds, hasCode: codeColumn(l.cols) === 0, measure: measureAt }) : null;
  const columns = order ? [order.lead, ...order.rest] : l.cols.map((_, i) => i);
  const rows = all ? l.rows : l.rows.slice(0, TABLE_PREVIEW_ROWS);
  const left = (i: number) => LEFT_KINDS.includes(l.kinds[i]);

  // A fade at the right edge while columns are hidden there.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const check = () => setMore(el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
    check();
    el.addEventListener("scroll", check, { passive: true });
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(check) : null;
    ro?.observe(el);
    return () => { el.removeEventListener("scroll", check); ro?.disconnect(); };
  }, [narrow, all]);

  return (
    <>
      <div className="relative">
        <div ref={scrollRef} className="overflow-auto scroll-inner" style={{ maxHeight: all ? TABLE_MAX_H : undefined }}>
          <table className="ai-rt">
            <thead>
              <tr>
                {columns.map((i, ci) => {
                  const pin = !!order && ci === 0;
                  return (
                    <th key={l.cols[i].key} scope="col" className={`${left(i) ? "text-left" : "num"}${pin ? " ai-rt-pin" : ""}`}>
                      {l.labels[i]}
                      {pin && order.sub != null ? <span className="ai-rt-code block">{l.labels[order.sub]}</span> : null}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, ri) => (
                <tr key={ri} className="ai-tr">
                  {columns.map((i, ci) => {
                    const pin = !!order && ci === 0;
                    const bar = bars[i];
                    const pct = bar ? Math.max(2, (Number(r[l.cols[i].key]) / bar.max) * 100) : 0;
                    const cls = [
                      left(i) ? "" : "num", l.kinds[i] === "text" ? "ai-rt-text" : "", l.kinds[i] === "inr" ? "ai-rt-money" : "",
                      pin ? "ai-rt-pin" : "", bar ? "ai-rt-barred" : "",
                    ].filter(Boolean).join(" ");
                    return (
                      <td key={l.cols[i].key} className={cls}>
                        {/* The data bar, square, in the column's family (never the accent; coral only for
                            money missed), hatched for non-formulary as on the dashboards, ending in a
                            2px cap of the family's edge (a pastel never stands alone: DESIGN.md "The
                            Edge Rule"). It runs in its own track left of the figure's slot, so the cap
                            never strikes through a digit. */}
                        {bar ? (
                          <span className="flex items-center gap-2">
                            <span aria-hidden="true" className="ai-rt-track relative flex-auto self-stretch">
                              <span className="absolute inset-y-0 left-0 pointer-events-none" style={{
                                width: `${pct}%`,
                                background: bar.hatched ? hatchFill(FAMILY[bar.family].fill) : FAMILY[bar.family].fill,
                                borderRight: `${BAR_CAP}px solid ${FAMILY[bar.family].edge}`,
                              }} />
                            </span>
                            <span className="flex-none text-right" style={{ minWidth: `${slots[i]}ch` }}>{cellText(l, r, i)}</span>
                          </span>
                        ) : <span>{cellText(l, r, i)}</span>}
                        {pin && order.sub != null ? <span className="ai-rt-code block">{cellText(l, r, order.sub)}</span> : null}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {more ? <span aria-hidden="true" className="ai-fade-r absolute right-0 top-0 bottom-0 w-10 pointer-events-none" /> : null}
      </div>
      {l.rows.length > TABLE_PREVIEW_ROWS ? (
        <div className="px-2 py-1.5" style={{ borderTop: `1px solid ${T.hair}` }}>
          <button type="button" onClick={() => setAll((v) => !v)} aria-expanded={all}
            className="ai-ghost inline-flex items-center gap-1 h-8 px-2.5 text-[13px] font-semibold" style={{ borderRadius: T.r, color: T.ink }}>
            {all ? "Show the first 8 rows" : `Show all ${l.rows.length} rows`}
            <TbChevronDown size={14} aria-hidden="true" style={{ transform: all ? "rotate(180deg)" : "none", transition: `transform .18s ${EASE}` }} />
          </button>
        </div>
      ) : null}
      {/* "Showing top 50 of N rows" moves to the sources line; any other note stays here. */}
      {table.note && !rowsShown(table.note) ? <p className="ai-rt-note px-3 py-2" style={{ borderTop: `1px solid ${T.hair}` }}>{table.note}</p> : null}
    </>
  );
});

/** What the PNG download needs from Plotly (src/types/plotly.d.ts types the module as any). */
type PlotlyImage = { downloadImage: (gd: Element, opts: Record<string, unknown>) => Promise<unknown> };

/** A chart's title in words: "Spend by vendor name" is the SQL alias talking. */
const chartTitle = (f: AiFigure) => humanLabel(String(f?.layout?.title?.text || "Chart").replace(/_/g, " "));

/** The table's tools: copy (formatted for email, plain numbers for a sheet), CSV, share. */
function TableTools({ table, question }: { table: AiTable; question?: string }) {
  const [done, flash] = useFlash<"copied" | "failed">();
  const [share, setShare] = useState(false);
  // Read after mount: the static export prerenders without a navigator.
  useEffect(() => { setShare(canShareFiles()); }, []);
  const copyLabel = done === "copied" ? "Table copied" : done === "failed" ? "Table not copied" : "Copy table, for Excel and email";
  return (
    <>
      <button type="button" onClick={async () => flash((await copyTable(table)) ? "copied" : "failed")}
        aria-label={copyLabel} title={copyLabel} className={TOOL}
        style={done ? { color: done === "copied" ? T.good : T.bad } : undefined}>
        {done === "copied" ? <TbCheck size={16} aria-hidden="true" /> : done === "failed" ? <TbX size={16} aria-hidden="true" /> : <TbCopy size={16} aria-hidden="true" />}
      </button>
      <button type="button" onClick={() => downloadTableCsv(table)} aria-label="Download the table as CSV" title="Download the table as CSV" className={TOOL}>
        <TbDownload size={16} aria-hidden="true" />
      </button>
      {share ? (
        <button type="button" onClick={() => { void shareTable(table, question); }} aria-label="Share the table as a CSV file" title="Share the table as a CSV file (mail, Teams, WhatsApp…)" className={TOOL}>
          <TbShare size={16} aria-hidden="true" />
        </button>
      ) : null}
    </>
  );
}

/** A turn that failed after its answer was written: what is missing, in plain words; the
 *  reference for the data team under Details. */
function PartialNotice({ raw, hasTable, className }: { raw: string; hasTable: boolean; className?: string }) {
  const n = partialNotice(raw, { hasTable });
  return (
    <Notice kind="watch" title={n.title} details={n.ref ? `Reference ${n.ref}` : undefined} className={className}>
      {n.body}
    </Notice>
  );
}

/** ONE evidence card per answer: the chart or the table behind it, switched in its head, with
 *  the sources line in its foot. */
function EvidenceCard({ turn, tables, scope: rawScope, notice, sources }: {
  turn: TurnBlock;
  tables: AiTable[];
  /** The filters the answer applied (the backend's `scope`). */
  scope?: string;
  notice?: string;
  sources: React.ReactNode;
}) {
  const cardRef = useRef<HTMLElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const narrow = useNarrowBox(cardRef, NARROW_TABLE_PX);
  const figures = turn.figures.map((f) => f.figure).filter((f): f is AiFigure => !!f);
  const views = evidenceViews(figures.map((f) => (f.data || []).map((t: { type?: string }) => String(t?.type ?? ""))), tables.length);
  // Chart first; a choice the reader made stays, and until then a chart arriving after the
  // table still leads.
  const [picked, setPicked] = useState<string | null>(null);
  const view = views.find((v) => v.key === picked) ?? views[0];
  const scope = coversLine(rawScope);
  const figure = view?.kind === "chart" ? figures[view.index] : null;
  const table = view?.kind === "table" ? tables[view.index] : tables[0];
  const title = figure ? chartTitle(figure) : table?.title ? hospitalise(table.title) : "Table";

  const downloadPng = async () => {
    try {
      // Loaded on click: a static import put Plotly (1.5 MB gzipped) into this chunk, and
      // through the pop-up onto every dashboard page.
      const mod: { default?: PlotlyImage } = await import("plotly.js-dist-min");
      const Plotly = mod.default ?? (mod as unknown as PlotlyImage);
      const gd = bodyRef.current?.querySelector(".js-plotly-plot");
      if (gd) await Plotly.downloadImage(gd, { format: "png", height: 720, width: 1280, scale: 2, filename: `hcg-${title.replace(/[^a-z0-9]+/gi, "-").toLowerCase().slice(0, 40)}` });
    } catch { /* noop */ }
  };

  return (
    <section ref={cardRef} className="ai-ev" aria-label={title}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pl-4 pr-2 py-2">
        <div className="min-w-0 flex-1 basis-48">
          <h3 className="ai-ev-title truncate" title={title}>{title}</h3>
          {scope ? <p className="ai-src truncate" title={scope}>Covers: {scope}</p> : null}
        </div>
        {views.length > 1 ? (
          <Segmented label="Show the evidence as" value={view.key} options={views.map((v) => ({ key: v.key, label: v.label }))} onChange={setPicked} />
        ) : null}
        <div className="flex items-center gap-0.5">
          {figure ? (
            <button type="button" onClick={downloadPng} aria-label="Download the chart as PNG" title="Download the chart as PNG" className={TOOL}>
              <TbPhoto size={16} aria-hidden="true" />
            </button>
          ) : null}
          {table ? <TableTools table={table} question={turn.question} /> : null}
        </div>
      </div>
      <div ref={bodyRef}>
        {notice ? <PartialNotice raw={notice} hasTable={tables.length > 0} className="m-3" /> : null}
        {figure ? <div className="px-2 pt-2 pb-1"><PlotlyChart figure={figure} /></div> : null}
        {!figure && table ? <TableView table={table} narrow={narrow} /> : null}
      </div>
      <div className="ai-ev-foot px-4 py-1">{sources}</div>
    </section>
  );
}

// ── Sources ────────────────────────────────────────────────────────────────────

/** One query the answer rests on: its plain purpose and row count, its SQL on request. */
function QueryItem({ q }: { q: NonNullable<AiMsg["queries"]>[number] }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <li className="pl-1">
      <div className="flex flex-wrap items-center gap-x-2">
        <span>{hospitalise(q.purpose || "Query")}</span>
        <span className="ai-src" style={q.error ? { color: T.bad } : undefined}>
          · {q.error ? "failed" : q.rows != null ? `${q.rows.toLocaleString("en-IN")} row${q.rows === 1 ? "" : "s"}` : ""}
        </span>
        <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-controls={id}
          className="ai-ghost ai-src inline-flex items-center gap-0.5 h-8 px-1.5" style={{ borderRadius: T.r, color: T.ink }}>
          {open ? "Hide SQL" : "Show SQL"}
        </button>
      </div>
      {open ? <pre id={id} className="ai-sql ai-pop mt-1 px-3 py-2.5 overflow-x-auto whitespace-pre-wrap break-words">{q.error || q.sql}</pre> : null}
    </li>
  );
}

/** The sources line, and the panel it opens: what the trust state means, what the answer
 *  covers, the steps the assistant took and each query it ran. */
function Sources({ m, note, scope }: { m: AiMsg; note?: string; scope?: string }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const queries = m.queries || [];
  const steps = m.trace || [];
  const covers = coversLine(scope);
  const { trust, parts } = sourcesLine({ verified: m.verified, error: m.error, queries: queries.length, note });
  const hasPanel = queries.length > 0 || steps.length > 0;
  const items: React.ReactNode[] = [
    trust ? (
      <span key="trust" className={`inline-flex items-center gap-1 ai-src-${trust.tone}`}>
        {trust.tone === "good" ? <TbShieldCheck size={14} aria-hidden="true" /> : <TbAlertTriangle size={14} aria-hidden="true" />}
        {trust.text}
      </span>
    ) : null,
    ...parts.map((p) => <span key={p}>{p}</span>),
    hasPanel ? (
      <button key="btn" type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-controls={panelId}
        className="ai-ghost inline-flex items-center gap-0.5 h-8 px-1.5 -mx-1.5 font-semibold" style={{ borderRadius: T.r, color: T.ink }}>
        Sources
        <TbChevronDown size={13} aria-hidden="true" style={{ transform: open ? "rotate(180deg)" : "none", transition: `transform .18s ${EASE}` }} />
      </button>
    ) : null,
  ].filter(Boolean);
  if (!items.length) return null;
  return (
    <div>
      <div className="ai-src flex flex-wrap items-center gap-x-1.5 min-h-8">
        {items.map((it, i) => (
          <React.Fragment key={i}>{i ? <span aria-hidden="true">·</span> : null}{it}</React.Fragment>
        ))}
      </div>
      {open ? (
        <div id={panelId} className="ai-sources ai-pop pt-1 pb-3 space-y-3">
          {trust ? <p>{trust.detail}</p> : null}
          {covers ? <p><span className="font-semibold" style={{ color: T.ink }}>Covers:</span> {covers}</p> : null}
          {steps.length ? (
            <section>
              <h3>What I did</h3>
              <ol className="mt-1 space-y-0.5">{steps.map((s, i) => <li key={i} className="pl-1">{hospitalise(s)}</li>)}</ol>
            </section>
          ) : null}
          {queries.length ? (
            <section>
              <h3>{queries.length === 1 ? "The query" : `The ${queries.length} queries`}</h3>
              <ol className="mt-1">{queries.map((q, i) => <QueryItem key={i} q={q} />)}</ol>
            </section>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

// ── The prose ──────────────────────────────────────────────────────────────────

/** How the answer's markdown renders: a table in the result table's frame, inline code as
 *  words unless it is an identifier (answerMarkdown). */
const MARKDOWN: Components = {
  table: ({ node: _node, ...props }) => <div className="ai-md-table"><table {...props} /></div>, // eslint-disable-line @typescript-eslint/no-unused-vars -- react-markdown's AST node must not reach the DOM
  code: ({ node: _node, className, children, ...props }) => { // eslint-disable-line @typescript-eslint/no-unused-vars -- as above
    const raw = String(children ?? "");
    // A fenced block (a language class, or the newline it ends in) stays code.
    if (className || raw.includes("\n")) return <code className={className} {...props}>{children}</code>;
    const c = inlineCode(raw);
    return c.id ? <code className="ai-id">{c.text}</code> : <>{c.text}</>;
  },
};
const REMARK = [remarkGfm];
const REHYPE = [rehypeNumericCells];

/** The backend bakes an unverified-figures caveat into the answer TEXT (rather than
 *  relying on a badge alone) so that copying or exporting the answer carries the warning
 *  with it. On screen that string would render as a yellow emoji and a line of italics on
 *  top of the answer. Split it out here: the words stay in `m.text` for copy and export,
 *  and the reader gets one notice, styled like a notice. */
const CAVEAT_RE = /^\s*⚠️\s*_?(.+?)_?\s*(?:\n\n|$)/;
function splitCaveat(text: string): { caveat: string | null; body: string } {
  const t = text || "";
  if (!t.trimStart().startsWith("⚠️")) return { caveat: null, body: t };
  const m = t.match(CAVEAT_RE);
  if (!m) return { caveat: null, body: t };
  return { caveat: m[1].replace(/_/g, "").trim(), body: t.slice(m[0].length) };
}

/** One written message. `lead`: the answer's first, whose first paragraph is its lead. */
const BotProse = React.memo(function BotProse({ m, lead }: { m: AiMsg; lead: boolean }) {
  const { caveat, body } = splitCaveat(m.text || "");
  return (
    <div className="w-full">
      {caveat ? (
        // A failed turn's own message reads as an error; a flagged answer's as a caution.
        <div className="flex items-start gap-2 mb-4 px-3 py-2.5 text-[14px] leading-[20px]"
             style={{ maxWidth: T.measure, borderRadius: T.r, ...(m.error ? { background: T.badBg, color: T.bad } : { background: T.warnBg, color: T.warn }) }}>
          <TbAlertTriangle size={16} className="flex-shrink-0 mt-[2px]" aria-hidden="true" />
          <span>{caveat}</span>
        </div>
      ) : null}
      <div className={["ai-prose", lead ? "ai-lead" : "", m.streaming ? "ai-caret" : ""].filter(Boolean).join(" ")}>
        <ReactMarkdown remarkPlugins={REMARK} rehypePlugins={REHYPE} components={MARKDOWN}>{body}</ReactMarkdown>
      </div>
    </div>
  );
});

/** Copy the answer: the rendered prose for an email, clean text (no **) everywhere else. */
function CopyButton({ text, proseRef }: { text: string; proseRef: React.RefObject<HTMLDivElement | null> }) {
  const [done, flash] = useFlash<"copied" | "failed">();
  const label = done === "copied" ? "Answer copied" : done === "failed" ? "Answer not copied" : "Copy answer";
  return (
    <button type="button" onClick={async () => flash((await copyAnswer(proseRef.current, text)) ? "copied" : "failed")}
      title={label} aria-label={label} className={TOOL}
      style={done ? { color: done === "copied" ? T.good : T.bad } : undefined}>
      {done === "copied" ? <TbCheck size={16} aria-hidden="true" /> : done === "failed" ? <TbX size={16} aria-hidden="true" /> : <TbCopy size={16} aria-hidden="true" />}
    </button>
  );
}

/** The question, in a neutral bubble on the right, with when it was asked and the page it was
 *  asked from under it. An <h2>, so a screen reader still moves question to question. */
function UserBubble({ question, at, ctx }: { question: string; at?: number; ctx?: AiPageContext }) {
  if (!question) return null;
  const when = stamp(at, Date.now());
  const page = ctx ? ctxLine(ctx) : "";
  return (
    <div className="ai-q flex flex-col items-end">
      <h2 className="ai-c-bubble">{question}</h2>
      {when || page ? (
        <div className="ai-c-meta mt-1.5 max-w-full flex justify-end gap-1.5 min-w-0">
          {/* The time shows on hover or focus, as in ChatGPT, and always on a touch screen,
              which has no hover. The dot goes with it, so a hidden time leaves no stray "·". */}
          {when ? (
            <span className="ai-c-time flex-shrink-0 inline-flex gap-1.5 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100">
              <time dateTime={new Date(at as number).toISOString()}>{when}</time>
              {page ? <span aria-hidden="true">·</span> : null}
            </span>
          ) : null}
          {page ? <span className="truncate min-w-0">Asked on {page}</span> : null}
        </div>
      ) : null}
    </div>
  );
}

/** A one-row answer's key figures: a card each in its family's wash (answerColours), framed in the
 *  family's fill, the label in its ink above the figure. As many to a row as fit at 148px: four in
 *  the page's column, two in the pop-up and on a phone. */
function KeyFigures({ figures }: { figures: KeyFigure[] }) {
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(148px,1fr))] gap-2 mb-5">
      {figures.map((f) => {
        const c = keyFigureColours(f);
        return (
          <div key={f.label} className="ai-kf" style={{ background: c.background, borderColor: c.border }}>
            <div className="ai-c-kl" style={{ color: c.label }}>{f.label}</div>
            <div className="ai-c-kv mt-1">{f.value}</div>
          </div>
        );
      })}
    </div>
  );
}

/** The answer: key figures, prose, then the evidence card (or, without evidence, the sources
 *  line), and a notice when part of the turn failed. Plain prose on white — no card, no avatar. */
function AssistantAnswer({ turn, meta, spoken, stats, streaming, notice, proseRef }: {
  turn: TurnBlock;
  /** The turn's metadata (verification, queries, steps, scope), once there is any. */
  meta: AiMsg | null;
  spoken: AiMsg[];
  stats: KeyFigure[] | null;
  streaming: boolean;
  notice?: string;
  proseRef: React.RefObject<HTMLDivElement | null>;
}) {
  const tables = turn.tables.map((t) => t.table).filter((t): t is AiTable => !!t);
  const evidenceTables = stats ? [] : tables;
  const hasEvidence = turn.figures.some((f) => f.figure) || evidenceTables.length > 0;
  const sources = meta && !streaming ? <Sources m={meta} note={evidenceTables[0]?.note} scope={meta.scope} /> : null;
  return (
    <div className="ai-answer">
      {stats && !streaming ? <KeyFigures figures={stats} /> : null}

      <div ref={proseRef}>{spoken.map((t, i) => <BotProse key={t.id} m={t} lead={i === 0} />)}</div>

      {hasEvidence ? (
        <div className="ai-wide mt-5"><EvidenceCard turn={turn} tables={evidenceTables} scope={meta?.scope} notice={notice} sources={sources} /></div>
      ) : (
        <>
          {notice ? <div className="mt-5" style={{ maxWidth: T.measure }}><PartialNotice raw={notice} hasTable={tables.length > 0} /></div> : null}
          {sources ? <div className="mt-3">{sources}</div> : null}
        </>
      )}
    </div>
  );
}

/** The row under an answer: Try again on a failed turn, then Copy answer, Regenerate and
 *  Export. Waits until the answer has finished writing. */
function ActionRow({ m, isLast, proseRef, onExport, onRegenerate }: {
  /** The turn's metadata message, with the turn's whole written text and `streaming`. */
  m: AiMsg;
  isLast: boolean;
  proseRef: React.RefObject<HTMLDivElement | null>;
  onExport?: (kind: "excel" | "pdf") => void;
  onRegenerate?: () => void;
}) {
  if (m.streaming) return null;
  return (
    <div className="mt-2 flex items-center gap-1 flex-wrap min-h-[32px]">
      {/* A failed turn gets a retry you can see, on every screen. */}
      {m.error && onRegenerate ? (
        <button type="button" onClick={onRegenerate}
          className="ai-tool inline-flex items-center gap-1.5 h-8 px-3 text-[13px] font-semibold mr-1"
          style={{ border: `1px solid ${T.field}`, borderRadius: T.r, color: T.ink }}>
          <TbRefresh size={14} aria-hidden="true" /> Try again
        </button>
      ) : null}

      {/* Tools, not claims: on older answers they fade in on hover or focus, so they stop
          competing with the reading. The latest answer's stay, and so do they all on a
          touch screen, which has no hover. */}
      <span className={`ai-c-actions ml-auto inline-flex items-center gap-0.5${isLast ? "" : " opacity-0 group-hover:opacity-100 focus-within:opacity-100 has-[[aria-expanded=true]]:opacity-100 [@media(hover:none)]:opacity-100"}`}>
        {m.text ? <CopyButton text={m.text} proseRef={proseRef} /> : null}
        {onRegenerate && !m.error ? (
          <button type="button" onClick={onRegenerate} title="Regenerate response" aria-label="Regenerate response" className={TOOL}>
            <TbRefresh size={16} aria-hidden="true" />
          </button>
        ) : null}
        {onExport ? <ExportMenu label="Export this answer" trigger="icon" placement="up-end" onExcel={() => onExport("excel")} onPdf={() => onExport("pdf")} /> : null}
      </span>
    </div>
  );
}

/** Follow-up questions: a short list of rows that ask the question when pressed. */
function FollowUps({ options, onOption }: { options: string[]; onOption: (o: string) => void }) {
  return (
    <div role="group" aria-label="Suggested next questions" className="ai-c-follow mt-4 flex flex-col" style={{ maxWidth: T.measure }}>
      {options.map((o) => (
        <button key={o} type="button" onClick={() => onOption(o)}
          className="ai-c-chip flex items-center gap-2.5 min-h-9 px-2 py-2 text-left w-full">
          <TbCornerDownRight size={15} className="flex-shrink-0" style={{ color: T.mut }} aria-hidden="true" />
          <span>{o}</span>
        </button>
      ))}
    </div>
  );
}

/** One turn: the question, the answer, the action row and, under the latest answer once it
 *  is done, the follow-up questions. */
export function ChatTurn({ turn, isLast, busy, onOption, onExport, onRegenerate }: {
  turn: TurnBlock;
  isLast: boolean;
  /** An answer is being worked on (follow-ups wait for it). */
  busy: boolean;
  onOption: (o: string) => void;
  onExport?: (kind: "excel" | "pdf") => void;
  onRegenerate?: () => void;
}) {
  const proseRef = useRef<HTMLDivElement>(null);
  // Everything the assistant actually wrote, and separately the message that carries the
  // turn's metadata (verification, follow-ups, the queries it ran, its steps and scope) —
  // which is the last one whether or not it happens to hold any prose.
  const spoken = turn.texts.filter((t) => (t.text || "").trim() || t.streaming);
  const meta = turn.texts[turn.texts.length - 1];
  const m = spoken[spoken.length - 1] || meta;
  const stats = keyFigures(turn.tables[0]?.table);
  const streaming = turn.texts.some((t) => t.streaming);
  // Set when part of the turn failed after its answer was written: the answer stands, and
  // this says a chart or table may be missing from under it.
  const notice = [...turn.texts].reverse().find((t) => t.notice)?.notice;
  const merged: AiMsg | null = meta ? {
    ...meta,
    // copy copies what was WRITTEN, which may live on an earlier message
    text: spoken.map((t) => t.text || "").filter(Boolean).join("\n\n") || meta.text,
    options: meta.options?.length ? meta.options : m?.options,
    verified: meta.verified ?? m?.verified,
    queries: meta.queries?.length ? meta.queries : m?.queries,
    trace: meta.trace?.length ? meta.trace : m?.trace,
    scope: meta.scope || m?.scope,
    streaming,
  } : null;
  const options = merged?.options || [];

  return (
    <article className="ai-turn group">
      <UserBubble question={turn.question} at={turn.at} ctx={turn.ctx} />
      <AssistantAnswer turn={turn} meta={merged} spoken={spoken} stats={stats} streaming={streaming} notice={notice} proseRef={proseRef} />
      {merged ? <ActionRow m={merged} isLast={isLast} proseRef={proseRef} onExport={onExport} onRegenerate={onRegenerate} /> : null}
      {showFollowUps({ isLast, streaming, busy, hasOptions: options.length > 0 }) ? <FollowUps options={options} onOption={onOption} /> : null}
    </article>
  );
}
