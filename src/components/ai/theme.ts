// ── AI Analyst surface tokens ───────────────────────────────────────────────────
//
// The chat's names for the app's own design tokens (src/styles/tokens.ts, DESIGN.md "AI chat"):
// the same white, charcoal, neutral greys, magenta details, status tones, crisp radii and the one
// overlay shadow as the dashboards, so an answer about a dashboard looks like that dashboard. Every value here is a
// token; the keys are the jobs the chat gives them.
//
// ONE scale. If a colour or radius is needed and it is not here, look again at what is.
import { COLORS, RADII, SHADOWS } from "@/styles/tokens";

export const T = {
  // ── grounds ──
  canvas:  COLORS.surface,          // the thread: a white reading surface
  surface: COLORS.surface,          // cards, menus, the composer
  rail:    COLORS.surface,          // the conversation list: white, a rule on its right edge
  sunk:    COLORS["surface-sunk"],  // hover wells, table heads
  tile:    COLORS["surface-tint"],  // the question bubble, icon tiles, a pressed header button

  // ── ink ──
  ink:   COLORS.ink,                // headings, figures, the focus ring
  ink2:  COLORS["ink-2"],           // body prose
  /** Labels, meta, icons, axis ticks: the app's neutral grey (6.0:1 on white). */
  mut:   COLORS.sub,
  /** 2.6:1: disabled controls, decorative icons and hover edges ONLY, never text to read. */
  faint: COLORS.faint,
  /** Input placeholders: 4.8:1 on white (on white and surface-sunk only). */
  placeholder: COLORS.placeholder,

  // ── lines ──
  line: COLORS.rule,                // every real border (the frames: hairlines, not shadows)
  lineStrong: COLORS["rule-strong"], // a chip's, a segmented control's or a secondary button's frame
  hair: COLORS.line,                // dividers inside a block
  /** The edge of what you type into, lit when it has focus (3.6:1, WCAG 1.4.11). */
  field: COLORS["field-edge"],

  // ── the one primary ──
  dark:   COLORS.primary,           // primary buttons, send, Deep while on
  darkHi: COLORS["primary-hover"],  // its hover

  // ── the one accent, HCG magenta, in precise details only (DESIGN.md "The Magenta Is Rare Rule") ──
  accent:     COLORS.accent,          // the analyst mark's dot, the focus ring
  accentDeep: COLORS["accent-deep"],  // the launcher's fill, a selected option's words, links
  accentTint: COLORS["accent-tint"],  // the open conversation, a selected option

  // ── meaning only: the app's status tones (text-safe on their own washes) ──
  good: COLORS.good, goodBg: COLORS["good-tint"],
  warn: COLORS["watch-ink"], warnBg: COLORS["watch-tint"],
  bad:  COLORS["bad-ink"], badBg: COLORS["bad-tint"],

  // ── the app's radii (all crisp) and its one shadow ──
  rs: RADII.mark,     // icon tiles, data bars, badges
  r:  RADII.control,  // chips, nav rows, buttons, the question bubble, the composer
  r2: RADII.card,     // the evidence card, tables, notices, the pop-up
  /** Floating things only: menus, the scroll-to-latest button, the pop-up, the launcher. A resting
   *  surface has a 1px `line` frame and no shadow. */
  pop:  SHADOWS.overlay,

  /** ONE column, shared by the question, the composer and the start screen, so the input lines
   *  up with the text above it. */
  thread: 768,
  /** The answer's reading measure inside that column: about 78 characters of 16px Figtree a line
   *  (measured at 1440: 42rem, the first estimate, held 95). The prose, the caveat and the
   *  follow-up list share it. */
  measure: "35rem",
  /** How wide the evidence may grow on the full page, centred under the prose. A 50-row table
   *  squeezed into the 768px column scrolls sideways for no reason. In the pop-up the evidence
   *  is simply the column's width. */
  wide: 1024,
  /** The thread's side padding: on the full page from the sm breakpoint up, and below it
   *  (and in the pop-up). */
  gutter: 24,
  gutterSm: 16,
  /** The composer dock's side padding in the pop-up and on a phone: tighter than the
   *  thread's, so the composer keeps 287px in a 311px pop-up. */
  dockSm: 12,
} as const;

/** One easing for the whole surface. Motion is 120–240ms and never moves more than 6px:
 *  a reading surface that bounces is a reading surface you stop trusting. */
export { EASE } from "@/styles/tokens";
