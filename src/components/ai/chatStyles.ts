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

  /* The question: a soft grey bubble on the right. */
  .ai-c-bubble {
    background: ${T.tile}; color: ${T.ink}; border-radius: ${T.r3}px;
    padding: 10px 16px; max-width: 80%;
    font-size: 15px; line-height: 1.55; font-weight: 400; letter-spacing: 0;
    white-space: pre-wrap; overflow-wrap: anywhere; text-align: left;
  }
  .ai-c-meta { font-size: 11.5px; line-height: 1.4; color: ${T.mut}; font-variant-numeric: tabular-nums; }
  .ai-c-time { transition: opacity .15s ${EASE}; }

  /* Key figures: big numbers on one baseline, no box. */
  .ai-c-kv { font-size: 24px; font-weight: 600; letter-spacing: -0.025em; line-height: 1; color: ${T.ink}; font-variant-numeric: tabular-nums; }
  .ai-c-kl { font-size: 12px; color: ${T.mut}; text-transform: capitalize; }

  .ai-c-thinking { font-size: 14px; }

  /* ── the answer, set as prose ─────────────────────────────────────────
     One size throughout, as a chat reads; headings, lists and tables actually styled,
     because answers here run to several paragraphs with figures and sub-lists. */
  .ai-prose { max-width: none; font-size: 15px; line-height: 1.7; color: ${T.ink2}; }
  .ai-prose p { margin: 0 0 14px; } .ai-prose p:last-child { margin-bottom: 0; }
  .ai-prose > p:first-child { color: ${T.ink}; }
  .ai-prose strong { color: ${T.ink}; font-weight: 600; }
  .ai-prose ol, .ai-prose ul { margin: 11px 0 15px; padding-left: 20px; }
  .ai-prose li { margin: 6px 0; padding-left: 3px; }
  .ai-prose li::marker { color: ${T.faint}; }
  .ai-prose a { color: ${T.dark}; text-underline-offset: 2px; }
  .ai-prose h1, .ai-prose h2, .ai-prose h3 {
    color: ${T.ink}; font-weight: 600; line-height: 1.4; letter-spacing: -0.01em;
    margin: 20px 0 8px;
  }
  .ai-prose h1 { font-size: 17px; } .ai-prose h2 { font-size: 16px; } .ai-prose h3 { font-size: 15px; }
  .ai-prose > *:first-child { margin-top: 0; }
  .ai-prose hr { border: 0; border-top: 1px solid ${T.line}; margin: 20px 0; }
  .ai-prose blockquote { margin: 14px 0; padding: 1px 0 1px 14px; border-left: 2px solid ${T.line}; color: ${T.mut}; }
  .ai-prose code {
    font-family: ui-monospace, "SF Mono", Menlo, monospace; font-size: 12.5px;
    background: ${T.sunk}; padding: 1.5px 5px; border-radius: 5px; color: ${T.ink2};
  }
  /* markdown tables: the model is told not to emit these, but when it does they must
     not render as raw pipes running off the edge */
  .ai-prose table { width: 100%; border-collapse: collapse; margin: 13px 0; font-size: 13px; display: block; overflow-x: auto; }
  .ai-prose th, .ai-prose td { padding: 8px 11px; text-align: left; border-bottom: 1px solid ${T.hair}; white-space: nowrap; }
  .ai-prose th { color: ${T.mut}; font-weight: 600; background: ${T.sunk}; }

  /* caret on the last line while tokens land */
  .ai-caret > *:last-child::after {
    content: ""; display: inline-block; width: 2px; height: 1em; margin-left: 2px;
    vertical-align: -2px; background: ${T.dark}; animation: aiCaret 1s steps(2) infinite;
  }
  @keyframes aiCaret { 0%,50%{opacity:1} 51%,100%{opacity:0} }
  .ai-tr:hover { background: ${T.sunk}; }
  .ai-tr { transition: background-color .12s linear; }

  /* ── the start screen ─────────────────────────────────────────────── */
  .ai-c-h { font-size: 28px; line-height: 1.25; font-weight: 600; letter-spacing: -0.02em; color: ${T.ink}; }
  .ai-c-sub { font-size: 16px; line-height: 1.5; font-weight: 400; color: ${T.mut}; }
  .ai-c-starter { background: ${T.surface}; border: 1px solid ${T.line}; border-radius: ${T.r2}px; transition: background-color .16s ${EASE}, border-color .16s ${EASE}; }
  .ai-c-starter:hover { background: ${T.sunk}; border-color: ${T.dash}; }
  .ai-c-st { font-size: 13.5px; font-weight: 600; line-height: 1.35; color: ${T.ink}; }
  .ai-c-ss { font-size: 12px; line-height: 1.35; color: ${T.mut}; }

  /* ── one interaction language ─────────────────────────────────────────
     Every quiet control (copy, export, PNG, regenerate, how I got this) shares one hover. */
  .ai-ghost { transition: background-color .14s ${EASE}, opacity .14s ${EASE}; }
  .ai-ghost:hover { background: ${T.sunk}; }
  .ai-item { transition: background-color .12s linear; }
  .ai-item:hover { background: ${T.sunk}; }
  /* A 32px icon button: the answer's tools and the composer's mic. */
  .ai-c-icon { border-radius: ${T.r}px; color: ${T.mut}; background: transparent; transition: background-color .14s ${EASE}, color .14s ${EASE}; }
  .ai-c-icon:hover { background: ${T.sunk}; color: ${T.ink2}; }
  .ai-c-actions { transition: opacity .15s ${EASE}; }
  /* A follow-up suggestion. */
  .ai-c-chip {
    font-size: 13px; line-height: 1.35; color: ${T.ink2}; background: transparent;
    border: 1px solid ${T.line}; border-radius: 999px;
    transition: border-color .16s ${EASE}, background-color .16s ${EASE};
  }
  .ai-c-chip:hover { background: ${T.sunk}; border-color: ${T.dash}; }

  /* ── the composer: one rounded box ────────────────────────────────────
     Lit only while its TEXT BOX has focus, not when End, Stop or Deep inside it does. */
  .ai-composer {
    background: ${T.surface}; border: 1px solid ${T.line}; border-radius: ${T.r4}px;
    box-shadow: ${T.lift}; overflow: visible;
    transition: border-color .16s ${EASE}, box-shadow .16s ${EASE};
  }
  .ai-composer:has(textarea:focus) { border-color: ${T.dash}; box-shadow: ${T.liftFocus}; }
  .ai-c-ctl { font-size: 12.5px; font-weight: 500; }
  .ai-tool { transition: background-color .14s ${EASE}, border-color .14s ${EASE}; }
  .ai-tool:hover { background: ${T.sunk}; border-color: ${T.dash}; }
  .ai-send { transition: filter .14s ${EASE}, opacity .14s ${EASE}, background-color .14s ${EASE}; }
  .ai-send:not(:disabled):hover { filter: brightness(1.07); }
  .ai-send:not(:disabled):active { filter: brightness(.94); }
  /* Send: charcoal when there is something to send, a flat grey when there is not. */
  .ai-c-send { background: ${T.dark}; color: #fff; }
  .ai-c-send:not(:disabled):hover { background: ${T.darkHi}; filter: none; }
  .ai-c-send:disabled { background: ${T.dash}; cursor: default; }

  .ai-kbd {
    font-family: inherit; font-size: 10.5px; padding: 1px 4px; margin: 0 1px;
    border: 1px solid ${T.line}; border-bottom-width: 2px; border-radius: 4px;
    background: ${T.surface}; color: ${T.mut};
  }
  .ai-link { transition: color .14s ${EASE}; }
  .ai-link:hover { color: ${T.ink2}; }

  /* ── keyboard focus, visible everywhere ───────────────────────────── */
  .ai-ghost:focus-visible, .ai-tool:focus-visible, .ai-send:focus-visible,
  .ai-c-chip:focus-visible, .ai-c-icon:focus-visible, .ai-c-starter:focus-visible,
  .ai-link:focus-visible, .ai-item:focus-visible {
    outline: 2px solid ${T.dark}; outline-offset: 2px;
  }

  /* ── the pop-up and the phone: one step smaller ───────────────────── */
  ${FLOATER} .ai-prose { font-size: 14.5px; line-height: 1.65; }
  ${FLOATER} .ai-prose h1 { font-size: 16px; } ${FLOATER} .ai-prose h2 { font-size: 15px; } ${FLOATER} .ai-prose h3 { font-size: 14.5px; }
  ${FLOATER} .ai-c-bubble { max-width: 88%; font-size: 14.5px; line-height: 1.5; }
  ${FLOATER} .ai-c-kv { font-size: 20px; }
  ${FLOATER} .ai-c-thinking { font-size: 13.5px; }
  ${FLOATER} .ai-c-h { font-size: 20px; line-height: 1.3; }
  ${FLOATER} .ai-c-sub { font-size: 14px; }
  ${FLOATER} .ai-c-st { font-size: 13px; }
  ${PHONE} {
    .ai-prose { font-size: 14.5px; line-height: 1.65; }
    .ai-prose h1 { font-size: 16px; } .ai-prose h2 { font-size: 15px; } .ai-prose h3 { font-size: 14.5px; }
    .ai-c-bubble { max-width: 88%; font-size: 14.5px; line-height: 1.5; }
    .ai-c-kv { font-size: 20px; }
    .ai-c-thinking { font-size: 13.5px; }
    .ai-c-h { font-size: 20px; line-height: 1.3; }
    .ai-c-sub { font-size: 14px; }
    .ai-c-st { font-size: 13px; }
  }

  /* ── motion: 6px, 160–320ms, once ──────────────────────────────────── */
  @keyframes aiIn { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
  .ai-fade { animation: aiIn .32s ${EASE} both; }
  .ai-msg  { animation: aiIn .26s ${EASE} both; }
  .ai-pop  { animation: aiIn .16s ${EASE} both; }
  .ai-jump { animation: aiIn .2s ${EASE} both; transition: background-color .14s ${EASE}; }
  .ai-jump:hover { background: ${T.sunk}; }
  /* The wait is 4–8s of real work, so it gets a real indicator: a pulse that says
     "running" and text that says WHAT is running. The conversation row uses the same
     shimmer while it thinks. */
  @keyframes aiPulse { 0%,100% { transform: scale(1); opacity: 1 } 50% { transform: scale(.55); opacity: .35 } }
  .ai-pulse { animation: aiPulse 1.1s ${EASE} infinite; }
  @keyframes aiShimmer { from { background-position: 200% 0 } to { background-position: -200% 0 } }
  .ai-shimmer {
    background: linear-gradient(90deg, ${T.mut} 0%, ${T.mut} 38%, ${T.ink} 50%, ${T.mut} 62%, ${T.mut} 100%);
    background-size: 200% 100%;
    -webkit-background-clip: text; background-clip: text; color: transparent;
    animation: aiShimmer 2.2s linear infinite;
  }

  @media (prefers-reduced-motion: reduce) {
    .ai-fade, .ai-msg, .ai-pop, .ai-jump, .ai-shimmer { animation: none !important; }
    .ai-shimmer { color: ${T.mut}; -webkit-text-fill-color: ${T.mut}; }
    .ai-pulse { animation: none !important; }
    .ai-ghost, .ai-item, .ai-tool, .ai-composer, .ai-send, .ai-link, .ai-tr,
    .ai-c-actions, .ai-c-icon, .ai-c-meta, .ai-c-time, .ai-c-chip, .ai-c-starter, .ai-h-icon { transition: none !important; }
  }

  .ai-scroll { scrollbar-width: thin; scrollbar-color: ${T.dash} transparent; }
  .ai-scroll::-webkit-scrollbar { width: 10px; }
  .ai-scroll::-webkit-scrollbar-thumb { background: ${T.dash}; border-radius: 8px; border: 3px solid transparent; background-clip: content-box; }
  .ai-scroll::-webkit-scrollbar-thumb:hover { background: ${T.faint}; background-clip: content-box; }
`;
