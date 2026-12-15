// The chat's stylesheet (AiChat renders it). Built once at module load, since T and EASE are
// constants, not as a fresh template string on every render, which during streaming is
// every frame. Plain CSS through GlobalStyle, never `<style jsx>` (see GlobalStyle.tsx).
//
// Two things to know before editing:
// - This sheet is NOT in a cascade layer, so it beats every Tailwind utility. A class here
//   sets colour, type and motion; layout (display, size, spacing) stays in the markup's
//   utilities, or an `md:hidden` on the same element would silently lose.
// - The pop-up's smaller sizes hang off the chat root's `data-ai-variant="floater"`, and the
//   phone sizes off `max-width: 639.98px` (just under Tailwind's sm).
//
// Chat-only class names added for this layout carry an `ai-c-` prefix, so they can never
// collide with AiSessions' global `.ai-navrow` / `.ai-iconbtn` / `.ai-menu` rules.
import { FONT_MONO, TYPE } from "@/styles/tokens";
import { T, EASE } from "./theme";

/** How much of the scroll viewport the LAST turn leaves free under itself, so a new
 *  question can travel to the top of the screen while its short answer fills in (see the
 *  `--ai-vh` observer in AiChat). */
export const LAST_TURN_RESERVE_PX = 190;

const PHONE = "@media (max-width: 639.98px)";
const FLOATER = '[data-ai-variant="floater"]';

export const CHAT_CSS = `
  /* ── widths ───────────────────────────────────────────────────────────
     --ai-gutter: the thread's side padding. --ai-dock: the composer dock's.
     --ai-wide: how far a chart or table may grow past the prose (0 = the column). */
  [data-ai-variant] { --ai-gutter: ${T.gutterSm}px; --ai-dock: ${T.dockSm}px; --ai-wide: 0px; }
  [data-ai-variant="page"] { --ai-wide: ${T.wide}px; }
  @media (min-width: 640px) {
    [data-ai-variant="page"] { --ai-gutter: ${T.gutter}px; --ai-dock: ${T.gutter}px; }
  }

  /* The scroll area is the container the evidence measures itself against. */
  .ai-scroll { container-type: inline-size; }
  .ai-thread {
    width: 100%; margin-inline: auto;
    max-width: calc(${T.thread}px + 2 * var(--ai-gutter));
    padding: 32px var(--ai-gutter) 24px;
  }
  ${FLOATER} .ai-thread { padding-top: 24px; padding-bottom: 20px; }
  /* The composer dock: the same reading measure as the thread, so the box lines up with
     the prose above it. */
  .ai-dock { padding: 8px var(--ai-dock) 12px; }
  .ai-dock-col, .ai-start-col { width: 100%; margin-inline: auto; max-width: ${T.thread}px; }

  /* A chart or a table: as wide as the column, or on the full page up to --ai-wide,
     centred under the prose and never past the visible width minus the gutters. */
  .ai-wide {
    --w: max(100%, min(var(--ai-wide), 100cqi - 2 * var(--ai-gutter)));
    width: var(--w);
    margin-inline: calc((100% - var(--w)) / 2);
  }

  /* ── the thread ───────────────────────────────────────────────────────
     Turns are separated by space alone: the question bubble already marks where each
     one starts. */
  .ai-thread > * + * { margin-top: 40px; }
  ${FLOATER} .ai-thread > * + * { margin-top: 28px; }
  /* Room for the newest question to reach the top of the viewport. Without it a two-line
     answer has nothing beneath it to scroll against, so the question stays stranded
     mid-screen. Only the last turn reserves it, and only down to a floor, so a finished
     conversation does not end in a screen of blank. */
  .ai-thread > *:last-child { min-height: max(0px, calc(var(--ai-vh, 0px) - ${LAST_TURN_RESERVE_PX}px)); }
  /* The answer starts 20px under its question (16px in the pop-up). */
  .ai-q + .ai-answer { margin-top: 20px; }
  ${FLOATER} .ai-q + .ai-answer { margin-top: 16px; }

  /* The question: a neutral tile on the right (4px corners), at the compact prose size. */
  .ai-c-bubble {
    background: ${T.tile}; color: ${T.ink2}; border-radius: ${T.r}px;
    padding: 10px 16px; max-width: 80%;
    font-size: ${TYPE["prose-compact"].size}px; line-height: ${TYPE["prose-compact"].line}px; font-weight: 400; letter-spacing: 0;
    white-space: pre-wrap; overflow-wrap: anywhere; text-align: left; text-wrap: pretty;
  }
  .ai-c-meta { font-size: ${TYPE.meta.size}px; line-height: ${TYPE.meta.line}px; color: ${T.mut}; font-variant-numeric: tabular-nums; }
  .ai-c-time { transition: opacity .15s ${EASE}; }

  /* Key figures: a card each, a label above its figure, as on the dashboards' KPI tiles. Each card
     is a wash of its family (answerColours.keyFigureColours, set inline), framed in the family's
     fill, 4px corners; the label in the family's ink. Sentence case. */
  .ai-kf { border: 1px solid; border-radius: ${T.r2}px; padding: 10px 12px 12px; min-width: 0; }
  .ai-c-kl { font-size: ${TYPE.meta.size}px; line-height: ${TYPE.meta.line}px; font-weight: 600; color: ${T.mut}; }
  .ai-c-kv {
    font-size: ${TYPE.figure.size}px; line-height: ${TYPE.figure.line}px; font-weight: 600; letter-spacing: ${TYPE.figure.tracking};
    color: ${T.ink}; font-variant-numeric: tabular-nums;
  }

  .ai-c-thinking { font-size: 14px; }

  /* ── the answer, set as prose ─────────────────────────────────────────
     16/26 on the full page, at most T.measure (about 78 characters a line) inside the 768px
     column; one step smaller in the pop-up and on a phone (below). Real bullets and numbers,
     headings a clear step up with more room above than below, figures in tabular digits. */
  .ai-prose {
    max-width: ${T.measure}; color: ${T.ink2}; text-wrap: pretty;
    font-size: ${TYPE.prose.size}px; line-height: ${TYPE.prose.line}px;
  }
  .ai-prose p { margin: 0 0 14px; } .ai-prose p:last-child { margin-bottom: 0; }
  /* The lead: the sentence that answers the question, a touch darker and bolder. */
  .ai-lead > p:first-child { color: ${T.ink}; font-weight: 500; }
  .ai-prose strong { color: ${T.ink}; font-weight: 600; font-variant-numeric: tabular-nums; }
  .ai-prose ol, .ai-prose ul { margin: 10px 0 16px; padding-left: 20px; }
  .ai-prose ul { list-style: disc; }
  .ai-prose ul ul { list-style: circle; }
  .ai-prose ol { list-style: decimal; }
  .ai-prose li { margin: 6px 0; padding-left: 4px; }
  .ai-prose li::marker { color: ${T.ink2}; font-variant-numeric: tabular-nums; }
  .ai-prose a { color: ${T.ink}; text-decoration: underline; text-underline-offset: 3px; text-decoration-color: ${T.faint}; }
  .ai-prose h1, .ai-prose h2, .ai-prose h3, .ai-prose h4 { color: ${T.ink}; font-weight: 600; letter-spacing: -0.01em; text-wrap: balance; }
  /* An answer has no page title: an h1 takes the h2's size. */
  .ai-prose h1, .ai-prose h2 { font-size: ${TYPE.title.size}px; line-height: 26px; margin: 28px 0 8px; }
  .ai-prose h3, .ai-prose h4 { font-size: 16px; line-height: 24px; margin: 20px 0 6px; }
  .ai-prose > *:first-child { margin-top: 0; }
  .ai-prose hr { border: 0; border-top: 1px solid ${T.line}; margin: 20px 0; }
  .ai-prose blockquote { margin: 14px 0; padding: 2px 0 2px 14px; border-left: 2px solid ${T.line}; color: ${T.mut}; }
  /* Inline code reads as words (answerMarkdown.inlineCode); an identifier keeps a quiet mark. */
  .ai-prose code { font: inherit; color: inherit; }
  .ai-prose code.ai-id { font-variant-numeric: tabular-nums; background: ${T.sunk}; border: 1px solid ${T.hair}; border-radius: ${T.rs}px; padding: 0 5px; }
  .ai-prose pre { margin: 14px 0; padding: 10px 12px; background: ${T.sunk}; border: 1px solid ${T.line}; border-radius: ${T.r}px; overflow-x: auto; }
  .ai-prose pre code { font-family: ${FONT_MONO}; font-size: 12px; line-height: 18px; }
  /* A markdown table (the model is told not to write them; Deep answers and older chats still
     do) takes the result table's look: a framed block, a sunk head, figures right-aligned. */
  .ai-md-table { margin: 14px 0; max-width: 100%; overflow-x: auto; border: 1px solid ${T.line}; border-radius: ${T.r2}px; }
  .ai-prose table { border-collapse: collapse; font-size: 13px; line-height: 18px; min-width: min(100%, 360px); }
  .ai-prose th, .ai-prose td { padding: 10px 12px; text-align: left; border-top: 1px solid ${T.hair}; white-space: nowrap; }
  .ai-prose th { color: ${T.mut}; font-size: ${TYPE.meta.size}px; font-weight: 600; background: ${T.sunk}; border-top: 0; }
  .ai-prose td { color: ${T.ink}; }
  .ai-prose .num { text-align: right; font-variant-numeric: tabular-nums; }

  /* caret on the last line while tokens land */
  .ai-caret > *:last-child::after {
    content: ""; display: inline-block; width: 2px; height: 1em; margin-left: 2px;
    vertical-align: -2px; background: ${T.accentDeep}; animation: aiCaret 1s steps(2) infinite;
  }
  @keyframes aiCaret { 0%,50%{opacity:1} 51%,100%{opacity:0} }

  /* ── the evidence card: one per answer ─────────────────────────────────
     Its head (title, what it covers, the Chart | Table switch, the tools), its body (a chart,
     or a table showing 8 rows) and its foot (the sources line). A block, not a card: a 1px rule
     frame, 4px corners, no shadow. */
  /* One edge only (14-12-2026, "little clustered"): no rule under the head (its space parts it
     from the chart) and none over the foot (its sunk ground is the band). */
  .ai-ev { background: ${T.surface}; border: 1px solid ${T.line}; border-radius: ${T.r2}px; overflow: hidden; }
  .ai-ev-title { font-size: 13px; line-height: 18px; font-weight: 600; color: ${T.ink}; }
  .ai-ev-foot { background: ${T.sunk}; }
  .ai-src { font-size: ${TYPE.meta.size}px; line-height: ${TYPE.meta.line}px; font-weight: 500; color: ${T.mut}; font-variant-numeric: tabular-nums; }
  .ai-src-good { color: ${T.good}; } .ai-src-watch { color: ${T.warn}; }

  /* The result table: a sunk sticky head, 40px rows, figures right-aligned in tabular digits.
     A short table sizes to its content (never under 560px or the card), a wide one scrolls. */
  .ai-rt { border-collapse: separate; border-spacing: 0; font-size: 13px; line-height: 18px; width: max-content; min-width: min(100%, 560px); }
  .ai-rt th {
    position: sticky; top: 0; z-index: 2; background: ${T.sunk}; color: ${T.mut};
    font-size: ${TYPE.meta.size}px; line-height: ${TYPE.meta.line}px; font-weight: 600;
    padding: 10px 12px; border-bottom: 1px solid ${T.line}; white-space: nowrap;
  }
  .ai-rt td { padding: 11px 12px; border-top: 1px solid ${T.hair}; white-space: nowrap; color: ${T.ink2}; }
  .ai-rt tr:first-child td { border-top: 0; }
  .ai-rt .num { text-align: right; font-variant-numeric: tabular-nums; }
  .ai-rt .ai-rt-text { color: ${T.ink}; }
  .ai-rt .ai-rt-money { color: ${T.ink}; font-weight: 600; }
  /* A barred figure: the bar in its own track, 4px from the cell's left and from the row's top and
     bottom (the cell pads 11px), then the figure in a slot as wide as the column's widest, so the
     bar's edge cap never strikes through a digit. The row's layout is the markup's (flex). */
  .ai-rt td.ai-rt-barred { padding-left: 4px; }
  .ai-rt .ai-rt-track { min-width: 40px; margin: -7px 0; }
  .ai-rt .ai-rt-code { font-size: ${TYPE.meta.size}px; line-height: ${TYPE.meta.line}px; color: ${T.mut}; font-variant-numeric: tabular-nums; }
  /* The identifying column stays put while a narrow table scrolls sideways. */
  .ai-rt .ai-rt-pin { position: sticky; left: 0; z-index: 1; background: ${T.surface}; box-shadow: inset -1px 0 0 ${T.hair}; white-space: normal; min-width: 128px; max-width: 168px; }
  .ai-rt th.ai-rt-pin { z-index: 3; background: ${T.sunk}; }
  .ai-tr:hover td { background: ${T.sunk}; }
  .ai-tr td { transition: background-color .12s linear; }
  /* More columns to the right: a fade at the edge, while there are. */
  .ai-fade-r { background: linear-gradient(to right, transparent, ${T.surface}); }
  .ai-rt-note { font-size: ${TYPE.meta.size}px; line-height: ${TYPE.meta.line}px; color: ${T.mut}; }

  /* Sources: what was done, and each query's purpose with its SQL on request. */
  .ai-sources { font-size: 13px; line-height: 20px; color: ${T.ink2}; }
  .ai-sources ol { list-style: decimal; padding-left: 20px; }
  .ai-sources li::marker { color: ${T.mut}; font-variant-numeric: tabular-nums; }
  .ai-sources h3 { font-size: ${TYPE.meta.size}px; line-height: ${TYPE.meta.line}px; font-weight: 600; color: ${T.mut}; }
  .ai-sql { font-family: ${FONT_MONO}; font-size: 12px; line-height: 18px; color: ${T.ink2}; background: ${T.sunk}; border: 1px solid ${T.hair}; border-radius: ${T.r}px; }

  /* ── the start screen ─────────────────────────────────────────────── */
  .ai-c-h {
    font-size: ${TYPE.display.size}px; line-height: ${TYPE.display.line}px; font-weight: 600;
    letter-spacing: ${TYPE.display.tracking}; color: ${T.ink}; text-wrap: balance;
  }
  .ai-c-sub { font-size: 16px; line-height: 24px; font-weight: 400; color: ${T.mut}; }
  .ai-c-starter { background: ${T.surface}; border: 1px solid ${T.line}; border-radius: ${T.r2}px; transition: background-color .12s ${EASE}, border-color .12s ${EASE}; }
  .ai-c-starter:hover { background: ${T.sunk}; border-color: ${T.lineStrong}; }
  .ai-c-st { font-size: 13px; font-weight: 600; line-height: 18px; color: ${T.ink}; }
  .ai-c-ss { font-size: ${TYPE.meta.size}px; line-height: ${TYPE.meta.line}px; color: ${T.mut}; }

  /* ── one interaction language ─────────────────────────────────────────
     Every quiet control (copy, export, PNG, regenerate, sources) shares one hover. */
  .ai-ghost { transition: background-color .12s ${EASE}, opacity .12s ${EASE}; }
  .ai-ghost:hover { background: ${T.tile}; }
  .ai-item { transition: background-color .12s linear; }
  .ai-item:hover { background: ${T.sunk}; }
  /* A 32px icon button: the answer's tools and the composer's mic. */
  .ai-c-icon { border-radius: ${T.r}px; color: ${T.mut}; background: transparent; transition: background-color .12s ${EASE}, color .12s ${EASE}; }
  .ai-c-icon:hover { background: ${T.tile}; color: ${T.ink}; }
  .ai-c-actions { transition: opacity .15s ${EASE}; }
  /* The follow-up questions: a short list of 36px rows under the latest answer. */
  .ai-c-follow { border-top: 1px solid ${T.hair}; }
  .ai-c-chip {
    font-size: 13px; line-height: 18px; color: ${T.ink2}; background: transparent;
    border-bottom: 1px solid ${T.hair}; text-wrap: pretty;
    transition: background-color .12s ${EASE}, color .12s ${EASE};
  }
  .ai-c-chip:hover { background: ${T.sunk}; color: ${T.ink}; }

  /* ── the composer: one box, 4px corners, framed by the field edge, no shadow ─────────
     Lit only while its TEXT BOX has focus, not when End, Stop or Deep inside it does: the
     border turns ink and the accent ring shows, as every input's does. */
  .ai-composer {
    background: ${T.surface}; border: 1px solid ${T.field}; border-radius: ${T.r}px;
    overflow: visible; transition: border-color .18s ${EASE};
  }
  .ai-composer:has(textarea:focus-visible), .ai-composer:has(textarea:focus) { border-color: ${T.ink}; outline: 2px solid ${T.accent}; outline-offset: 2px; }
  .ai-c-ctl { font-size: ${TYPE.meta.size}px; font-weight: 600; }
  .ai-tool { transition: background-color .12s ${EASE}, border-color .12s ${EASE}; }
  .ai-tool:hover { background: ${T.sunk}; border-color: ${T.field}; }
  .ai-send { transition: background-color .12s ${EASE}, opacity .12s ${EASE}; }
  /* Send: charcoal when there is something to send, a quiet tile when there is not. */
  .ai-c-send { background: ${T.dark}; color: ${T.surface}; }
  .ai-c-send:not(:disabled):hover { background: ${T.darkHi}; }
  .ai-c-send:disabled { background: ${T.tile}; color: ${T.faint}; cursor: default; }

  .ai-kbd {
    font-family: inherit; font-size: ${TYPE.meta.size}px; line-height: 14px; padding: 0 4px; margin: 0 1px;
    border: 1px solid ${T.lineStrong}; border-bottom-width: 2px; border-radius: ${T.rs}px;
    background: ${T.surface}; color: ${T.mut};
  }
  .ai-link { transition: color .12s ${EASE}; }
  .ai-link:hover { color: ${T.ink}; }

  /* ── keyboard focus, visible everywhere: the app's accent ring ───────── */
  .ai-ghost:focus-visible, .ai-tool:focus-visible, .ai-send:focus-visible,
  .ai-c-chip:focus-visible, .ai-c-icon:focus-visible, .ai-c-starter:focus-visible,
  .ai-link:focus-visible, .ai-item:focus-visible {
    outline: 2px solid ${T.accent}; outline-offset: 2px;
  }
  .ai-c-chip:focus-visible { outline-offset: -2px; }

  /* ── the pop-up and the phone: prose one step smaller ─────────────── */
  ${FLOATER} .ai-prose { font-size: ${TYPE["prose-compact"].size}px; line-height: ${TYPE["prose-compact"].line}px; }
  ${FLOATER} .ai-c-bubble { max-width: 88%; }
  ${FLOATER} .ai-c-thinking { font-size: 13px; }
  ${FLOATER} .ai-c-h { font-size: 22px; line-height: 28px; }
  ${FLOATER} .ai-c-sub { font-size: 14px; line-height: 20px; }
  ${PHONE} {
    .ai-prose { font-size: ${TYPE["prose-compact"].size}px; line-height: ${TYPE["prose-compact"].line}px; }
    .ai-c-bubble { max-width: 88%; }
    .ai-c-thinking { font-size: 13px; }
    .ai-c-h { font-size: 22px; line-height: 28px; }
    .ai-c-sub { font-size: 14px; line-height: 20px; }
  }

  /* ── motion: one short fade, 6px at most ───────────────────────────── */
  @keyframes aiIn { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
  .ai-fade { animation: aiIn .24s ${EASE} both; }
  .ai-msg  { animation: aiIn .24s ${EASE} both; }
  .ai-pop  { animation: aiIn .16s ${EASE} both; }
  .ai-jump { animation: aiIn .2s ${EASE} both; transition: background-color .12s ${EASE}; }
  .ai-jump:hover { background: ${T.sunk}; }
  /* The wait is 4–8s of real work, so it gets a real indicator: an accent pulse that says
     "running" and text that says WHAT is running. The text (and the conversation row while it
     thinks) pulses its opacity, one property, no gradient. */
  @keyframes aiPulse { 0%,100% { transform: scale(1); opacity: 1 } 50% { transform: scale(.55); opacity: .35 } }
  .ai-pulse { animation: aiPulse 1.1s ${EASE} infinite; background: ${T.accent}; }
  @keyframes aiShimmer { 0%,100% { opacity: 1 } 50% { opacity: .55 } }
  .ai-shimmer { color: ${T.mut}; animation: aiShimmer 1.2s ${EASE} infinite; }

  @media (prefers-reduced-motion: reduce) {
    .ai-fade, .ai-msg, .ai-pop, .ai-jump, .ai-shimmer { animation: none !important; }
    .ai-pulse { animation: none !important; }
    .ai-ghost, .ai-item, .ai-tool, .ai-composer, .ai-send, .ai-link, .ai-tr td,
    .ai-c-actions, .ai-c-icon, .ai-c-meta, .ai-c-time, .ai-c-chip, .ai-c-starter, .ai-h-icon { transition: none !important; }
  }
`;
