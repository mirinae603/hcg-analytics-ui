// ── AI Analyst surface tokens ───────────────────────────────────────────────────
//
// LIGHT, WARM-NEUTRAL, CHARCOAL-LED — built to the reference design.
//
// The palette is warm grey rather than the blue-grey the rest of the dashboard uses:
// #F7F6F4 for the sidebar, white for the working canvas, and a single charcoal
// (#413B35) carrying every primary action — the New chat badge, the send button, the
// Deep toggle when it is on. There is no brand colour on this surface by design:
// colour is reserved for meaning (a checked figure is green, an unconfirmed one amber),
// so when something IS coloured here, it is telling you something.
//
// ONE scale. If a colour or radius is needed and it is not here, look again at what is —
// the dozen one-off greys this replaced (#eef0f4, #f7f8fb, #f2f4f8, #ecedf3 …) are exactly
// what made the old surface feel assembled rather than designed.
export const T = {
  // ── grounds ──
  canvas:  "#FFFFFF",   // the working area
  surface: "#FFFFFF",   // cards, menus, the composer
  rail:    "#F7F6F4",   // the sidebar
  sunk:    "#FAF9F7",   // hover wells, table headers, the conversation row
  tile:    "#F1EFEB",   // the question bubble, icon tiles on the starters
  hover:   "#EFEEEA",   // hover well on the rail

  // ── ink ──
  ink:   "#252220",     // headings, figures
  ink2:  "#4A4642",     // body prose
  // mut was #8B857E: 3.65:1 on white, under WCAG AA for the small meta text it carries.
  // #6E6862 is 5.5:1 on white, 5.1:1 on the rail and 4.6:1 on the active sidebar row.
  mut:   "#6E6862",     // labels, meta, icons, secondary greeting line
  // 2.5:1 — placeholders, disabled controls and decorative icons ONLY, never text to read
  faint: "#A9A39B",

  // ── lines ──
  line: "#E7E5E1",      // every real border
  hair: "#EFEDE9",      // dividers inside a block
  dash: "#DCD8D2",      // a firmer edge: hover borders, the focused composer, a disabled send

  // ── the one primary ──
  dark:   "#413B35",    // primary buttons, icon badges, send
  darkHi: "#544C44",    // its hover
  darkSoft: "#EDEAE5",  // a charcoal wash (selection, data bars)

  // ── the analyst mark (AnalystMark.tsx) ──
  // Drawn from the warm tones already here, not a new hue. The mark read these three and
  // they did not exist, so its accent dot had no fill and rendered black on the ink tile.
  accent:     "#413B35",   // = dark
  accent2:    "#A8907A",   // a warm tint, visible on the ink tile
  accentSoft: "#EDEAE5",   // = darkSoft

  // ── meaning only ──
  // good was #3F7D5C: 4.37:1 on its own badge ground; #36704F is 5.2:1
  good: "#36704F", goodBg: "#EDF4EF",
  warn: "#8A6318", warnBg: "#FAF2E4",
  bad:  "#A4463F", badBg:  "#F8ECEA",

  // ── one radius scale, two shadows ──
  r:  10,   // chips, nav rows, small buttons
  r2: 14,   // cards, inputs, evidence blocks
  r3: 18,   // the question bubble, menus
  r4: 26,   // the composer box
  /** A resting card's barely-there edge lift. */
  card: "0 1px 2px rgba(37,34,32,.05)",
  /** The composer at rest: it floats a little over the thread that scrolls under it. */
  lift: "0 1px 2px rgba(37,34,32,.04), 0 6px 20px -8px rgba(37,34,32,.12)",
  /** The composer while its text box has focus. */
  liftFocus: "0 1px 2px rgba(37,34,32,.05), 0 10px 28px -10px rgba(37,34,32,.20)",
  /** Floating things only: menus, the scroll-to-latest button. */
  pop:  "0 6px 14px -6px rgba(37,34,32,.12), 0 18px 42px -22px rgba(37,34,32,.30)",

  /** ONE reading measure, shared by the question, the answer's prose, the composer and the
   *  start screen, so the input lines up with the text above it. 768px is the column a
   *  chat reads in (ChatGPT and Claude use the same): a line of prose stays under ~90
   *  characters. */
  thread: 768,
  /** How wide a chart or a table may grow on the full page, centred under the prose. A
   *  50-row table squeezed into the 768px column scrolls sideways for no reason, so the
   *  evidence gets this room while the paragraphs keep their measure. In the pop-up the
   *  evidence is simply the column's width. */
  wide: 1024,
  /** The thread's side padding: on the full page from the sm breakpoint up, and below it
   *  (and in the pop-up). */
  gutter: 24,
  gutterSm: 16,
  /** The composer dock's side padding in the pop-up and on a phone: tighter than the
   *  thread's, so the composer keeps 287px in a 311px pop-up. */
  dockSm: 12,
} as const;

/** One easing for the whole surface. Motion is 140–220ms and never moves more than 6px:
 *  a reading surface that bounces is a reading surface you stop trusting. */
export const EASE = "cubic-bezier(.22,1,.36,1)";
