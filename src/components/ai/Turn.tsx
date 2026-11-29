"use client";
// ONE TURN of the conversation, laid out the way ChatGPT and Claude lay one out:
//
//   the question, in a soft grey bubble on the right;
//   the answer, as plain prose on white — no card, no avatar — with its key figures above
//   and the charts and tables it rests on inside it;
//   a small action row under it: the trust badge, "How I got this", and copy / regenerate /
//   export;
//   follow-up suggestions as quiet chips, under the latest answer only.
//
// The pieces are declared here at module scope, never inside AiChat's render: a component
// defined inside a render is a new component every frame, and React would remount it —
// throwing away an open "How I got this" panel and an Export menu mid-click.
//
// Loaded only with AiChat, which the pop-up and the /ai page both load on demand: this file
// brings react-markdown and, through PlotlyChart, Plotly.
import React, { useEffect, useId, useRef, useState } from "react";
import dynamic from "next/dynamic";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  TbShieldCheck, TbDatabase, TbChevronDown, TbDownload, TbCopy, TbCheck, TbRefresh, TbAlertTriangle,
  TbX, TbShare, TbCornerDownRight,
} from "react-icons/tb";
import type { AiMsg, AiPageContext } from "@/context/AiChatContext";
// Formatting, labelling and the Plant→Hospital rule live in ONE place, shared with the
// PDF/Excel export — they were implemented in the chat only, so the export shipped raw
// values ("2,025", "total_qty", "plant") long after the screen was correct.
import { fmtValue as fmt, hospitalise, humanLabel, humanLabels, kindOf } from "@/lib/aiFormat";
import { tableLayout, copyTable, downloadTableCsv, shareTable, canShareFiles } from "@/lib/aiExport";
import ExportMenu from "./ExportMenu";
import { ctxLine, showFollowUps, stamp, trustBadge, type TrustBadge } from "./chatLayout";
import { T, EASE } from "./theme";

const PlotlyChart = dynamic(() => import("./PlotlyChart"), { ssr: false });

type AiTable = NonNullable<AiMsg["table"]>;
type AiFigure = NonNullable<AiMsg["figure"]>;
/** A result table's column as the backend sends it. */
type AiColumn = { key: string; label?: string; kind?: string };
type AiRow = Record<string, unknown>;

/** How long "Copied" / "Not copied" shows before the button goes back to itself. */
const COPIED_MS = 1500;
const TABLE_FLASH_MS = 1600;
/** A table scrolls inside its card past this height; its header stays put. */
const TABLE_MAX_H = 440;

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

/** Pull headline figures out of a ONE-ROW result table.
 *
 *  A single-row table is not really a table — it is the answer's key figures wearing a
 *  grid. "How much is expiring in 90 days" returns exactly one row of value/qty/items,
 *  and rendering that as a header and one lonely line of cells buries the three numbers
 *  the reader actually came for. Multi-row results are genuinely tabular and are left
 *  alone; the chart leads those. */
export function headlineStats(t?: AiTable): { label: string; value: string }[] | null {
  if (!t || !t.rows || t.rows.length !== 1) return null;
  const all = (t.columns || []) as AiColumn[];
  const row = (t.rows[0] || {}) as AiRow;
  // The same unit rules as the table. This used to format with the backend's raw kind,
  // which has no year branch here, so a year printed as "2,026" in the largest type on screen.
  const kinds = all.map((c) => kindOf(c.key || c.label || "", row[c.key], c.kind));
  const labels = humanLabels(all.map((c) => c.label || c.key));
  const idx = all.map((_, i) => i).filter((i) => !["text", "id", "bool"].includes(kinds[i]));
  if (idx.length < 2 || idx.length > 4) return null;
  return idx.map((i) => ({ label: labels[i], value: fmt(row[all[i].key], kinds[i]) }));
}

/** Pick the column a reader is actually comparing across rows.
 *
 *  A result table here is nearly always a ranking — vendors by spend, SKUs by days on hand —
 *  and a column of right-aligned numbers makes you do the comparison arithmetic yourself:
 *  is ₹12.88 Cr close to ₹13.41 Cr? A bar behind the figure answers that at a glance, the
 *  way a spreadsheet's data bars do. Money wins over counts when both are present, because
 *  money is what the question was about. */
export function measureColumn(cols: AiColumn[], rows: AiRow[], kinds: string[]): { key: string; max: number } | null {
  if (rows.length < 3) return null;                 // two rows compare fine unaided
  // The RESOLVED kinds, not the declared ones: the bar used to sit behind a column the
  // cells formatted differently (or behind a 1-12 month number).
  const candidates = cols.map((c, i) => ({ c, k: kinds[i] })).filter((x) => x.k === "inr" || x.k === "num");
  const col = (candidates.find((x) => x.k === "inr") || candidates[0])?.c;
  if (!col) return null;
  let max = 0;
  for (const r of rows) {
    const n = Number(r[col.key]);
    if (!Number.isFinite(n)) return null;
    if (n < 0) return null;                          // a signed column is a change, not a magnitude
    if (n > max) max = n;
  }
  return max > 0 ? { key: col.key, max } : null;
}

// Memoised, like ChartCard and BotProse: while an answer streams the thread re-renders every
// animation frame, and every earlier turn's 50-row table was re-formatted cell by cell each
// time. Unchanged messages keep their object identity, so these skip cheaply.
export const LEFT_KINDS = ["text", "id", "bool"];
export const TableView = React.memo(function TableView({ table, question }: { table: AiTable; question?: string }) {
  // The code column first, as the Excel and PDF exports and the shared copies have it
  // (aiFormat.codeFirst): a brand is looked up, and told apart from a namesake, by its code.
  // No .slice(0, 12). The backend sends up to 50 rows AND a caption that says so
  // ("Showing top 50 of N rows") — truncating to 12 here made the table contradict its
  // own footnote, and quietly hid 38 rows of evidence the answer was resting on. Scroll
  // instead of truncate; the caption is now true.
  const layout = tableLayout(table);
  const cols = layout.cols as AiColumn[];
  const rows = layout.rows as AiRow[];
  const { labels, kinds } = layout;
  const measure = measureColumn(cols, rows, kinds);

  return (
    <div className="overflow-hidden group" style={{ border: `1px solid ${T.line}`, borderRadius: T.r2, background: T.surface }}>
      <TableTools table={table} question={question} />
      <div className="overflow-x-auto overflow-y-auto" style={{ maxHeight: TABLE_MAX_H }}>
        <table className="w-full text-[13px]" style={{ borderCollapse: "collapse" }}>
          <thead className="sticky top-0 z-10"><tr style={{ background: T.sunk, color: T.mut }}>
            {cols.map((c, ci) => (
              <th key={c.key}
                  className={`text-[12px] font-medium px-3.5 py-2.5 whitespace-nowrap ${LEFT_KINDS.includes(kinds[ci]) ? "text-left" : "text-right"}`}
                  style={{ borderBottom: `1px solid ${T.line}` }}>{labels[ci]}</th>
            ))}
          </tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="ai-tr" style={{ borderTop: i ? `1px solid ${T.hair}` : undefined }}>
                {cols.map((c, ci) => {
                  const isMeasure = measure?.key === c.key;
                  const pct = isMeasure ? Math.max(2, (Number(r[c.key]) / measure!.max) * 100) : 0;
                  return (
                    <td key={c.key}
                        className={`relative px-3.5 py-2.5 whitespace-nowrap ${LEFT_KINDS.includes(kinds[ci]) ? "" : "text-right tabular-nums"}`}
                        style={{ color: kinds[ci] === "text" ? T.ink : T.ink2, fontWeight: kinds[ci] === "inr" ? 600 : 400 }}>
                      {isMeasure ? (
                        <span aria-hidden className="absolute left-0 top-[3px] bottom-[3px] pointer-events-none"
                              style={{ width: `${pct}%`, background: T.darkSoft, borderRadius: "0 3px 3px 0" }} />
                      ) : null}
                      <span className="relative">{fmt(r[c.key], kinds[ci])}</span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {table.note ? <div className="px-3.5 py-2 text-[11px]" style={{ color: T.mut, background: T.sunk, borderTop: `1px solid ${T.line}` }}>{table.note}</div> : null}
    </div>
  );
});

/** A table's own bar: its title, and copy / CSV / share for passing it on as it is shown. */
function TableTools({ table, question }: { table: AiTable; question?: string }) {
  const [done, setDone] = useState<"copied" | "failed" | null>(null);
  const [share, setShare] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Read after mount: the static export prerenders without a navigator.
  useEffect(() => { setShare(canShareFiles()); }, []);
  useEffect(() => () => { if (timerRef.current) clearTimeout(timerRef.current); }, []);
  const flash = (s: "copied" | "failed") => {
    setDone(s);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setDone(null), TABLE_FLASH_MS);
  };
  const btn = "ai-ghost inline-flex items-center gap-1 text-[11px] font-medium px-2 py-1 flex-shrink-0";
  return (
    <div className="flex items-center justify-between gap-2 px-3 py-1.5" style={{ borderBottom: `1px solid ${T.line}`, background: T.surface }}>
      <span className="text-[12.5px] font-semibold truncate min-w-0" style={{ color: T.ink }} title={table.title}>{table.title ? hospitalise(table.title) : "Table"}</span>
      <span className="flex items-center gap-0.5">
        <button type="button" onClick={async () => flash((await copyTable(table)) ? "copied" : "failed")}
          title="Copy the table, ready to paste into an email, chat or sheet" className={btn}
          style={{ borderRadius: T.r, color: done === "copied" ? T.good : done === "failed" ? T.bad : T.mut }}>
          {done === "copied" ? <><TbCheck size={12} /> Copied</> : done === "failed" ? <><TbX size={12} /> Not copied</> : <><TbCopy size={12} /> Copy</>}
        </button>
        <button type="button" onClick={() => downloadTableCsv(table)} title="Download the table as a CSV file" className={btn} style={{ borderRadius: T.r, color: T.mut }}>
          <TbDownload size={12} /> CSV
        </button>
        {share && (
          <button type="button" onClick={() => { void shareTable(table, question); }} title="Share the table as a CSV file (mail, Teams, WhatsApp…)" className={btn} style={{ borderRadius: T.r, color: T.mut }}>
            <TbShare size={12} /> Share
          </button>
        )}
      </span>
    </div>
  );
}

/** What the PNG download needs from Plotly (src/types/plotly.d.ts types the module as any). */
type PlotlyImage = { downloadImage: (gd: Element, opts: Record<string, unknown>) => Promise<unknown> };

export const ChartCard = React.memo(function ChartCard({ figure }: { figure: AiFigure }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const rawTitle = figure?.layout?.title?.text || "Chart";
  // "Spend by vendor name" is the SQL alias talking, not the product
  const title = humanLabel(String(rawTitle).replace(/_/g, " "));
  const downloadPng = async () => {
    try {
      // Loaded on click. A synchronous require here was resolved at build time and put
      // Plotly (1.5 MB gzipped) into this component's chunk, and through the floater onto
      // every dashboard page, whether or not anyone opened the chat.
      const mod: { default?: PlotlyImage } = await import("plotly.js-dist-min");
      const Plotly = mod.default ?? (mod as unknown as PlotlyImage);
      const gd = wrapRef.current?.querySelector(".js-plotly-plot");
      if (gd) await Plotly.downloadImage(gd, { format: "png", height: 720, width: 1280, scale: 2, filename: `hcg-${String(title).replace(/[^a-z0-9]+/gi, "-").toLowerCase().slice(0, 40)}` });
    } catch { /* noop */ }
  };
  return (
    // The chart's own title carries the heading, rather than a generic "CHART" eyebrow.
    <div ref={wrapRef} className="w-full overflow-hidden group" style={{ border: `1px solid ${T.line}`, borderRadius: T.r2, background: T.surface }}>
      <div className="flex items-start justify-between gap-3 px-4 pt-3.5 pb-1">
        <span className="text-[13.5px] font-semibold leading-snug" style={{ color: T.ink }}>{title}</span>
        <button type="button" onClick={downloadPng} title="Download as PNG" aria-label="Download chart as PNG"
          className="ai-ghost inline-flex items-center gap-1 text-[11px] font-medium px-2 py-1 opacity-0 group-hover:opacity-100 focus:opacity-100 [@media(hover:none)]:opacity-100 flex-shrink-0"
          style={{ borderRadius: T.r, color: T.mut }}>
          <TbDownload size={12} /> PNG
        </button>
      </div>
      <div className="px-2 pb-2"><PlotlyChart figure={figure} title={title} /></div>
    </div>
  );
});

/** Copy the answer's written text. An icon on the action row; a tick for a moment after. */
export function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timerRef.current) clearTimeout(timerRef.current); }, []);
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); }
    catch {
      // Clipboard API needs a secure context; fall back to the old execCommand path
      // rather than silently doing nothing on an http:// dev box.
      const ta = document.createElement("textarea");
      ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); } catch { /* give up quietly */ }
      document.body.removeChild(ta);
    }
    setCopied(true);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setCopied(false), COPIED_MS);
  };
  const label = copied ? "Copied" : "Copy response";
  return (
    <button type="button" onClick={copy} title={label} aria-label={label}
      className="ai-c-icon w-8 h-8 inline-flex items-center justify-center flex-shrink-0"
      style={copied ? { color: T.good } : undefined}>
      {copied ? <TbCheck size={16} aria-hidden="true" /> : <TbCopy size={16} aria-hidden="true" />}
    </button>
  );
}

/** The backend bakes an unverified-figures caveat into the answer TEXT (rather than
 *  relying on a badge alone) so that copying or exporting the answer carries the warning
 *  with it. On screen that string would render as a yellow emoji and a line of italics on
 *  top of the answer. Split it out here: the words stay in `m.text` for copy and export,
 *  and the reader gets one notice, styled like a notice. */
export const CAVEAT_RE = /^\s*⚠️\s*_?(.+?)_?\s*(?:\n\n|$)/;
export function splitCaveat(text: string): { caveat: string | null; body: string } {
  const t = text || "";
  if (!t.trimStart().startsWith("⚠️")) return { caveat: null, body: t };
  const m = t.match(CAVEAT_RE);
  if (!m) return { caveat: null, body: t };
  return { caveat: m[1].replace(/_/g, "").trim(), body: t.slice(m[0].length) };
}

export const BotProse = React.memo(function BotProse({ m }: { m: AiMsg }) {
  const { caveat, body } = splitCaveat(m.text || "");
  return (
    <div className="w-full">
      {caveat ? (
        // A failed turn's own message reads as an error; a flagged answer's as a caution.
        <div className="flex items-start gap-2 mb-4 px-3 py-2.5 text-[13px] leading-[1.55]"
             style={m.error ? { background: T.badBg, color: T.bad, borderRadius: T.r } : { background: T.warnBg, color: T.warn, borderRadius: T.r }}>
          <TbAlertTriangle size={15} className="flex-shrink-0 mt-[2px]" aria-hidden="true" />
          <span>{caveat}</span>
        </div>
      ) : null}
      <div className="ai-prose">
        <div className={m.streaming ? "ai-caret" : undefined}>
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{body}</ReactMarkdown>
        </div>
      </div>
    </div>
  );
});

export function QueriesPanel({ id, queries }: { id?: string; queries: NonNullable<AiMsg["queries"]> }) {
  return (
    <div id={id} className="mt-2.5 space-y-2 ai-pop">
      {queries.map((q, i) => (
        <div key={i} className="overflow-hidden" style={{ border: `1px solid ${T.line}`, borderRadius: T.r2 }}>
          <div className="px-3 py-2 text-[11px] font-medium flex items-center justify-between" style={{ background: T.sunk, color: T.mut, borderBottom: `1px solid ${T.line}` }}>
            <span className="truncate pr-2">{q.purpose}</span>
            <span style={{ color: q.error ? T.bad : T.mut }}>{q.error ? "error" : `${q.rows} rows`}</span>
          </div>
          <pre className="px-3 py-2.5 text-[11px] leading-[1.6] overflow-x-auto whitespace-pre-wrap break-words" style={{ background: T.surface, color: T.ink2, fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", margin: 0 }}>{q.error ? q.error : q.sql}</pre>
        </div>
      ))}
    </div>
  );
}

/** The question, in a soft grey bubble on the right, with when it was asked and the page it
 *  was asked from under it. An <h2>, so a screen reader still moves question to question. */
export function UserBubble({ question, at, ctx }: { question: string; at?: number; ctx?: AiPageContext }) {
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

/** The answer: key figures, prose, then the charts and tables it rests on, then a notice
 *  when part of the turn failed. Plain prose on white — no card, no avatar. */
export function AssistantAnswer({ turn, spoken, stats, streaming, notice }: {
  turn: TurnBlock;
  spoken: AiMsg[];
  stats: { label: string; value: string }[] | null;
  streaming: boolean;
  notice?: string;
}) {
  const showEvidence = turn.figures.length > 0 || (turn.tables.length > 0 && !stats);
  return (
    <div className="ai-answer">
      {/* Key figures: numbers on one baseline separated by hairlines, no box. Two to a row
          on a phone, where a hairline cannot be dropped at each line's end. */}
      {stats && !streaming ? (
        <div className="grid grid-cols-2 gap-x-6 gap-y-3 sm:flex sm:flex-wrap sm:gap-0 mb-4">
          {stats.map((st, i) => (
            <div key={st.label} className={i < stats.length - 1 ? "sm:pr-6 sm:mr-6 sm:border-r" : undefined} style={{ borderColor: T.line }}>
              <div className="ai-c-kv">{st.value}</div>
              <div className="ai-c-kl mt-2">{st.label}</div>
            </div>
          ))}
        </div>
      ) : null}

      {spoken.map((t) => <BotProse key={t.id} m={t} />)}

      {showEvidence ? (
        <div className="mt-5 space-y-3">
          {turn.figures.map((f) => f.figure ? <div key={f.id} className="ai-wide"><ChartCard figure={f.figure} /></div> : null)}
          {turn.tables.map((t) => t.table && !stats ? <div key={t.id} className="ai-wide"><TableView table={t.table} question={turn.question} /></div> : null)}
        </div>
      ) : null}

      {notice ? (
        <p className="mt-3 text-[12.5px] leading-relaxed" style={{ color: T.mut }}>{notice}</p>
      ) : null}
    </div>
  );
}

/** The trust badge's words and its explanation, per state (chatLayout.trustBadge). */
const BADGE: Record<TrustBadge, { text: string; title: string }> = {
  dashboard: { text: "Same as your dashboard", title: "This figure comes from the same calculation the dashboard card uses — not re-derived by the assistant." },
  checked: { text: "Figures checked", title: "Every figure in this answer was checked back against the query results it came from." },
  "checked-corrected": { text: "Figures checked · auto-corrected", title: "Every figure in this answer was checked back against the query results it came from." },
};

/** The row under an answer: Try again on a failed turn, the trust badge, "How I got this",
 *  and the tools. Waits until the answer has finished writing. */
export function ActionRow({ m, isLast, onExport, onRegenerate }: {
  /** The turn's metadata message, with the turn's whole written text and `streaming`. */
  m: AiMsg;
  isLast: boolean;
  onExport?: (kind: "excel" | "pdf") => void;
  onRegenerate?: () => void;
}) {
  const [showSql, setShowSql] = useState(false);
  const panelId = useId();
  if (m.streaming) return null;
  const badge = trustBadge({ verified: m.verified, error: m.error });
  const nq = m.queries?.length || 0;
  return (
    <>
      <div className="mt-3 flex items-center gap-1 flex-wrap min-h-[32px]">
        {/* A failed turn gets a retry you can see, on every screen. */}
        {m.error && onRegenerate ? (
          <button type="button" onClick={onRegenerate}
            className="ai-tool inline-flex items-center gap-1.5 h-[28px] px-2.5 text-[12px] font-medium mr-1"
            style={{ border: `1px solid ${T.line}`, borderRadius: 999, color: T.ink2 }}>
            <TbRefresh size={13} aria-hidden="true" /> Try again
          </button>
        ) : null}
        {/* The badge never hides behind hover: it is a statement about how far the figures
            were checked. A flagged answer has none; its caution is the notice at its top. */}
        {badge ? (
          <span className="inline-flex items-center gap-1.5 px-2 h-[24px] text-[12px] font-medium mr-1" title={BADGE[badge].title}
                style={{ background: T.goodBg, color: T.good, borderRadius: T.r }}>
            <TbShieldCheck size={13} aria-hidden="true" /> {BADGE[badge].text}
          </span>
        ) : null}
        {nq ? (
          <button type="button" onClick={() => setShowSql((v) => !v)}
            title={`${nq} quer${nq > 1 ? "ies" : "y"} run`} aria-expanded={showSql} aria-controls={panelId}
            className="ai-ghost inline-flex items-center gap-1 h-7 px-2 text-[12px] font-medium"
            style={{ borderRadius: T.r, color: T.ink2 }}>
            <TbDatabase size={13} aria-hidden="true" /> How I got this
            <TbChevronDown size={12} aria-hidden="true" style={{ transform: showSql ? "rotate(180deg)" : "none", transition: `transform .18s ${EASE}` }} />
          </button>
        ) : null}

        {/* Tools, not claims: on older answers they fade in on hover or focus, so they stop
            competing with the reading. The latest answer's stay, and so do they all on a
            touch screen, which has no hover. */}
        <span className={`ai-c-actions ml-auto inline-flex items-center gap-0.5${isLast ? "" : " opacity-0 group-hover:opacity-100 focus-within:opacity-100 has-[[aria-expanded=true]]:opacity-100 [@media(hover:none)]:opacity-100"}`}>
          {m.text ? <CopyButton text={m.text} /> : null}
          {onRegenerate && !m.error ? (
            <button type="button" onClick={onRegenerate} title="Regenerate response" aria-label="Regenerate response"
              className="ai-c-icon w-8 h-8 inline-flex items-center justify-center flex-shrink-0">
              <TbRefresh size={16} aria-hidden="true" />
            </button>
          ) : null}
          {onExport ? <ExportMenu label="Export this answer" trigger="icon" placement="up-end" onExcel={() => onExport("excel")} onPdf={() => onExport("pdf")} /> : null}
        </span>
      </div>

      {showSql && m.queries ? <QueriesPanel id={panelId} queries={m.queries} /> : null}
    </>
  );
}

/** Follow-up suggestions: quiet chips that ask the question when pressed. */
export function FollowUps({ options, onOption }: { options: string[]; onOption: (o: string) => void }) {
  return (
    <div className="mt-4 flex flex-wrap gap-2">
      {options.map((o) => (
        <button key={o} type="button" onClick={() => onOption(o)}
          className="ai-c-chip inline-flex items-start gap-1.5 px-3 py-1.5 text-left max-w-full">
          <TbCornerDownRight size={13} className="flex-shrink-0 mt-[2px]" style={{ color: T.faint }} aria-hidden="true" />
          <span>{o}</span>
        </button>
      ))}
    </div>
  );
}

/** One turn: the question, the answer, the action row and, under the latest answer once it
 *  is done, the follow-up chips. */
export function ChatTurn({ turn, isLast, busy, onOption, onExport, onRegenerate }: {
  turn: TurnBlock;
  isLast: boolean;
  /** An answer is being worked on (follow-ups wait for it). */
  busy: boolean;
  onOption: (o: string) => void;
  onExport?: (kind: "excel" | "pdf") => void;
  onRegenerate?: () => void;
}) {
  // Everything the assistant actually wrote, and separately the message that carries the
  // turn's metadata (verification, follow-ups, the queries it ran) — which is the last one
  // whether or not it happens to hold any prose.
  const spoken = turn.texts.filter((t) => (t.text || "").trim() || t.streaming);
  const meta = turn.texts[turn.texts.length - 1];
  const m = spoken[spoken.length - 1] || meta;
  const stats = headlineStats(turn.tables[0]?.table);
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
    streaming,
  } : null;
  const options = merged?.options || [];

  return (
    <article className="ai-turn group">
      <UserBubble question={turn.question} at={turn.at} ctx={turn.ctx} />
      <AssistantAnswer turn={turn} spoken={spoken} stats={stats} streaming={streaming} notice={notice} />
      {merged ? <ActionRow m={merged} isLast={isLast} onExport={onExport} onRegenerate={onRegenerate} /> : null}
      {showFollowUps({ isLast, streaming, busy, hasOptions: options.length > 0 }) ? <FollowUps options={options} onOption={onOption} /> : null}
    </article>
  );
}
