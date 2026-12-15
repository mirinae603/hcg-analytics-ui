// The AI chat's small layout decisions, as plain functions: where the composer sits, which
// trust badge an answer earns, when follow-up chips and the thinking line show, the few
// lines of text built from data (the "Asked on" line, the time stamp, the placeholder), and
// the keyboard rules of the menus and of the phone's drawer.
//
// No imports and no JSX on purpose: tests/chat/chatLayout.test.mjs runs this file directly
// under `node --test`, which strips the types but cannot resolve "@/" paths or React.
// Run: npm run test:chat

/** When the empty full page centres its composer: a window wide AND tall enough. A phone in
 *  landscape (844 × 390) is wide but short; centred there, the keyboard would push the
 *  composer and the suggestions off the screen. */
export const CENTRED_MEDIA = "(min-width: 768px) and (min-height: 640px)";

/** How tall the text box grows before it scrolls, on the full page and in the pop-up. */
export const TEXTAREA_MAX_PAGE_PX = 200;
export const TEXTAREA_MAX_FLOATER_PX = 144;

export type ChatVariant = "page" | "floater";

/** "centred": the empty full page, the composer in the middle with the suggestions under
 *  it, as ChatGPT opens. "docked": the composer at the bottom, everywhere else (the pop-up,
 *  a conversation with messages, while one loads, and a window too small to centre in). */
export function composerPlacement(o: {
  variant: ChatVariant;
  hasMessages: boolean;
  loadingHistory: boolean;
  roomy: boolean;
}): "centred" | "docked" {
  return o.variant === "page" && !o.hasMessages && !o.loadingHistory && o.roomy ? "centred" : "docked";
}

/** The green badge an answer earns, from how far its figures were checked.
 *  "dashboard": the same calculation the dashboard card uses (canonical). "checked": every
 *  figure checked against the query results (ok). "checked-corrected": the same, and one
 *  was put right on the way (corrected). Anything else, flagged or unknown, earns nothing,
 *  and neither does a failed turn: nothing in an error was checked. */
export type TrustBadge = "dashboard" | "checked" | "checked-corrected";
export function trustBadge(o: { verified?: string | null; error?: boolean }): TrustBadge | null {
  if (o.error) return null;
  switch (o.verified) {
    case "canonical": return "dashboard";
    case "ok": return "checked";
    case "corrected": return "checked-corrected";
    default: return null;
  }
}

/** Follow-up suggestions show under the LATEST answer only, once it has finished: chips
 *  under every old turn clutter the thread, and a chip offered mid-answer would send a
 *  question about an answer not yet written. */
export function showFollowUps(o: { isLast: boolean; streaming: boolean; busy: boolean; hasOptions: boolean }): boolean {
  return o.isLast && !o.streaming && !o.busy && o.hasOptions;
}

/** The quiet "Thinking" line under the latest question, while its answer has not started to
 *  write itself (the writing is then the progress). Not for a question the voice
 *  conversation asked: its bar above the composer already says "Thinking…", and two
 *  thinking indicators at once read as two things happening. A typed question asked while
 *  a conversation runs still gets the line. */
export function showThinkingLine(o: { isLast: boolean; busy: boolean; answerStarted: boolean; voiceTurn: boolean }): boolean {
  return o.isLast && o.busy && !o.answerStarted && !o.voiceTurn;
}

// ── An answer's evidence and sources ─────────────────────────────────────────

/** The words a trust state says on the sources line, its tone, and what it means (shown in the
 *  Sources panel, so a touch screen gets the explanation too). A flagged answer says so in the
 *  watch tone; an answer saved before checks existed says nothing. */
export type TrustLine = { tone: "good" | "watch"; text: string; detail: string };
const TRUST: Record<TrustBadge | "flagged", TrustLine> = {
  dashboard: { tone: "good", text: "Same as your dashboard", detail: "These figures come from the same calculation the dashboard card uses, not re-derived by the assistant." },
  checked: { tone: "good", text: "Figures checked", detail: "Every figure in this answer was checked back against the query results it came from." },
  "checked-corrected": { tone: "good", text: "Figures checked (one corrected)", detail: "Every figure was checked back against the query results, and one was put right on the way." },
  flagged: { tone: "watch", text: "Not every figure checked", detail: "Some figures in this answer could not be checked against the query results. Treat them with care." },
};
export function trustLine(o: { verified?: string | null; error?: boolean }): TrustLine | null {
  if (o.error) return null;
  const badge = trustBadge(o);
  return badge ? TRUST[badge] : o.verified === "flagged" ? TRUST.flagged : null;
}

/** "Top 50 of 214 rows" from the backend's table note ("Showing top 50 of 214 rows."), or
 *  null when the note says something else (it then stays under the table, in its own words). */
export function rowsShown(note?: string | null): string | null {
  const m = /\b(?:top|first)\s+([\d,]+)\s+of\s+([\d,]+)\s+rows\b/i.exec(note || "");
  return m ? `Top ${m[1]} of ${m[2]} rows` : null;
}

/** "1 query" / "2 queries". */
export const queryCount = (n: number) => `${n} quer${n === 1 ? "y" : "ies"}`;

/** The sources line under an answer's evidence, as its parts: the trust state, how many
 *  queries the answer rests on, and how much of the table is shown, e.g.
 *  "Figures checked · 2 queries · Top 50 of 214 rows". */
export function sourcesLine(o: { verified?: string | null; error?: boolean; queries: number; note?: string | null }): { trust: TrustLine | null; parts: string[] } {
  const rows = rowsShown(o.note);
  return { trust: trustLine(o), parts: [o.queries ? queryCount(o.queries) : "", rows ?? ""].filter(Boolean) };
}

/** The longest Covers line (characters): past it the later filters are left to the Sources. */
export const COVERS_MAX = 120;

/** A part of a scope that is the assistant's own working, not words for a reader: a ranking's
 *  first entry ("#1 = …", kept for "the top one" in the next question) or a piece of SQL. */
const NOT_FOR_READERS = /^#\d+\s*=|\b(?:AND|OR|IN|LIKE|BETWEEN|SELECT|WHERE)\b|\(\s*'|^'/;

/** "category = M065-INJECTIONS (injection drugs)" → "category M065-INJECTIONS (injection drugs)";
 *  "material_group='M065'" → "material group M065". Anything else is kept as written. */
const inWords = (part: string): string => {
  const m = /^([a-z][a-z_ ]*?)\s*=\s*(.+)$/i.exec(part);
  if (!m) return part;
  return `${m[1].replace(/_/g, " ").trim().toLowerCase()} ${m[2].trim().replace(/^(['"])(.*)\1$/, "$2")}`;
};

/** What an answer covers, in words, from the `scope` the backend saves with it (DESIGN.md: the
 *  evidence box's "Covers: Aug-26 · All hospitals"). The scope is the assistant's note for the
 *  next question, not copy: its filters ("; ", " — " or ", key=value" apart) become words joined by
 *  " · ", "key = value" reads "key value", a ranking's "#1 = …" and any SQL are left out, and a
 *  company-wide answer says "all hospitals". The SQL fallback the backend writes when the model
 *  named no scope ("previous query used …") shows nothing: the Sources hold the queries. The line
 *  stops at COVERS_MAX characters, at a filter's end, with "…". */
export function coversLine(scope?: string | null): string {
  const raw = (scope || "").trim();
  if (!raw || /^previous (?:query used|filters:)/i.test(raw)) return "";
  const parts = raw
    .replace(/\s*\(company-wide\)\s*$/i, "; all hospitals")
    .split(/\s*;\s*|\s+[—–]\s+|,\s*(?=[a-z_]+\s*=)/i)
    .map((p) => p.trim())
    .filter((p) => p && !NOT_FOR_READERS.test(p))
    .map(inWords);
  let line = "";
  for (const p of parts) {
    const next = line ? `${line} · ${p}` : p;
    if (next.length > COVERS_MAX) return line ? `${line} …` : `${p.slice(0, COVERS_MAX - 1).trimEnd()}…`;
    line = next;
  }
  return line;
}

/** One choice of the evidence card's switch. */
export type EvidenceView = { key: string; label: string; kind: "chart" | "table"; index: number };

/** What the evidence card can show, chart first: "Chart | Table", or with several charts a word
 *  for each from its first trace ("Bar | Share | Trend | Table"). `charts` holds each chart's
 *  trace types. */
export function evidenceViews(charts: readonly (readonly string[])[], tables: number): EvidenceView[] {
  const word = (types: readonly string[]) => ({ bar: "Bar", pie: "Share", scatter: "Trend", waterfall: "Bridge", heatmap: "Heat map", treemap: "Share" } as Record<string, string>)[types[0]] ?? "Chart";
  const seen = new Map<string, number>();
  const name = (w: string) => { const k = (seen.get(w) ?? 0) + 1; seen.set(w, k); return k > 1 ? `${w} ${k}` : w; };
  const chartViews = charts.map((types, i): EvidenceView => ({ key: `chart-${i}`, label: charts.length > 1 ? name(word(types)) : "Chart", kind: "chart", index: i }));
  const tableViews = Array.from({ length: tables }, (_, i): EvidenceView => ({ key: `table-${i}`, label: tables > 1 ? `Table ${i + 1}` : "Table", kind: "table", index: i }));
  return [...chartViews, ...tableViews];
}

/** How many rows a table shows before "Show all N rows". */
export const TABLE_PREVIEW_ROWS = 8;

/** A narrow table's column order (a phone, the pop-up): the identifying column first, holding
 *  the name with the code under it (`sub`), then the measure, then the rest in their order. The
 *  code stays first in reading order, so the code-first rule holds; the figure asked for is no
 *  longer off the right edge. `kinds` are the columns' resolved kinds with the code column
 *  first when there is one (aiFormat codeFirst). */
export function narrowColumns(o: { kinds: readonly string[]; hasCode: boolean; measure: number }): { lead: number; sub: number | null; rest: number[] } {
  const textual = (k: string) => k === "text";
  const name = o.kinds.findIndex((k, i) => textual(k) && !(o.hasCode && i === 0));
  const lead = o.hasCode && name >= 0 ? name : o.hasCode ? 0 : Math.max(0, o.kinds.findIndex(textual));
  const sub = o.hasCode && name >= 0 ? 0 : null;
  const used = new Set([lead, sub, o.measure].filter((i): i is number => i != null && i >= 0));
  const rest = o.kinds.map((_, i) => i).filter((i) => !used.has(i));
  return { lead, sub, rest: o.measure >= 0 && o.measure !== lead ? [o.measure, ...rest] : rest };
}

/** The notice for a turn that failed after its answer was written, in plain words, with the
 *  backend's reference set apart for the data team. */
export function partialNotice(raw: string, o: { hasTable: boolean }): { title: string; body: string | null; ref: string | null } {
  const ref = /\(ref ([\w-]+)\)/.exec(raw)?.[1] ?? null;
  const words = raw.replace(/\s*\(ref [\w-]+\)\s*/, " ").trim();
  if (/chart/i.test(words) && /drawn/i.test(words)) {
    return { title: "The chart couldn't be drawn.", body: o.hasTable ? "The table has the same figures." : "The figures are in the answer above.", ref };
  }
  return { title: words || "Part of this answer couldn't be completed.", body: null, ref };
}

// ── What a screen reader hears ───────────────────────────────────────────────

/** The status region says the step being worked on at most this often. */
export const STATUS_GAP_MS = 2000;

/** How long to wait before saying a new step, `lastAt` being when the last one was said. */
export const statusDelay = (lastAt: number, now: number) => Math.max(0, lastAt + STATUS_GAP_MS - now);

/** An answer's first sentence, without its markdown or the unchecked-figures caveat: what
 *  "Answer ready" is followed by. A decimal point ("₹12.88 Cr") does not end a sentence. */
export function firstSentence(md: string): string {
  const text = (md || "")
    .replace(/^\s*⚠️[^\n]*\n+/, "")
    .replace(/\*\*|__|[*_`#>]/g, "")
    .replace(/^\s*([-•]|\d+\.)\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();
  const m = /^(.+?[.!?])(?=\s|$)/.exec(text);
  const s = m ? m[1] : text;
  return s.length > 220 ? `${s.slice(0, 219).trimEnd()}…` : s;
}

/** What the status region says when an answer finishes. */
export function answerAnnouncement(o: { text: string; error?: boolean }): string {
  const first = firstSentence(o.text);
  return o.error ? `No answer. ${first}` : `Answer ready. ${first}`.trim();
}

/** Whether the pop-up's launcher shows its unread dot: an answer finished while the pop-up was
 *  closed, and it has not been opened since. */
export function launcherUnread(o: { unread: boolean; wasBusy: boolean; busy: boolean; open: boolean }): boolean {
  if (o.open) return false;
  return o.unread || (o.wasBusy && !o.busy);
}

/** "Formulary compliance · Doctors · Aug-26 · All Hospitals" */
export function ctxLine(c: { label?: string; monthLabel?: string; hospital?: string }): string {
  return [c.label, c.monthLabel, c.hospital].filter(Boolean).join(" · ");
}

/** "2:47 PM" for today, "30 Aug, 2:47 PM" once it isn't — a bare time on a three-day-old
 *  conversation tells you nothing, and a full date on every turn of today's is noise.
 *  `now` is passed in (Date.now()) so the rule can be tested. */
export function stamp(ms: number | undefined, now: number): string {
  if (!ms) return "";
  const d = new Date(ms);
  const t = d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  const today = new Date(now);
  const sameDay = d.getDate() === today.getDate() && d.getMonth() === today.getMonth() && d.getFullYear() === today.getFullYear();
  return sameDay ? t : `${d.toLocaleDateString(undefined, { day: "numeric", month: "short" })}, ${t}`;
}

/** A starter's accessible name: its title AND the question it asks, which the card shows
 *  only as a title tooltip. */
export function starterLabel(h: string, q: string): string {
  return `${h}: ${q}`;
}

/** The text box's placeholder. On the empty screen the suggestions sit under the composer
 *  when it is centred and above it when it is docked, so the empty wording names neither. */
export function placeholderFor(o: { hasMessages: boolean; pageLabel?: string | null }): string {
  if (o.hasMessages) return "Ask a follow-up…";
  if (o.pageLabel) return `Ask about ${o.pageLabel.split(" · ")[0].toLowerCase()}…`;
  return "Ask away, or start with a suggestion…";
}

/** The parts of a key or mouse event bindMenuDismiss reads. */
export type MenuEvent = { key?: string; target: unknown; defaultPrevented: boolean; preventDefault(): void };

/** The two calls a binding needs from `window` (any EventTarget will do in a test). */
export type ListenerTarget<E> = {
  addEventListener(type: string, fn: (e: E) => void, capture?: boolean): void;
  removeEventListener(type: string, fn: (e: E) => void, capture?: boolean): void;
};

export type MenuEventTarget = ListenerTarget<MenuEvent>;

/** What a small popover menu (Export, a conversation's ⋯) listens to while it is open:
 *  a press outside it closes it, and so does Esc, wherever the keyboard focus is. Returns
 *  the cleanup, for a React effect to hand back.
 *
 *  Esc is heard on the window in the CAPTURE phase, before anything else on the page, and is
 *  marked used (preventDefault). That is what keeps it from also ending a running voice
 *  conversation, whose window listener hears it last and skips a used key
 *  (escEndsConversation), and from also closing the drawer the menu sits in. Listening only
 *  on the menu's own element was not enough: after a mouse click Safari leaves focus on the
 *  page body, not on the trigger, so the key never reached the menu. A key another menu has
 *  already used is left alone, so one Esc closes one menu.
 *
 *  `close(true)` asks for focus to go back to the trigger (Esc); `close(false)` leaves it
 *  where the outside press put it. */
export function bindMenuDismiss(
  target: MenuEventTarget,
  o: { inside: (node: unknown) => boolean; close: (refocus: boolean) => void },
): () => void {
  const onKey = (e: MenuEvent) => {
    if (e.key !== "Escape" || e.defaultPrevented) return;
    e.preventDefault();
    o.close(true);
  };
  const onPress = (e: MenuEvent) => { if (!o.inside(e.target)) o.close(false); };
  target.addEventListener("keydown", onKey, true);
  target.addEventListener("mousedown", onPress);
  return () => {
    target.removeEventListener("keydown", onKey, true);
    target.removeEventListener("mousedown", onPress);
  };
}

/** What can take the keyboard by Tab inside a panel: links, enabled form controls and
 *  buttons, and anything given a non-negative tabindex. */
export const TABBABLE = [
  "a[href]", "button:not([disabled])", "input:not([disabled])", "select:not([disabled])",
  "textarea:not([disabled])", "[tabindex]:not([tabindex='-1'])",
].join(", ");

/** Where Tab moves the keyboard inside a modal panel, given its tabbable `items` in order:
 *  past the last back to the first, before the first (Shift+Tab, `back`) round to the last,
 *  and from anywhere outside the panel (the page body after a click on the backdrop's edge,
 *  say) to its first or last. null: the move stays inside, so the browser makes it. */
export function trapTab<T>(o: { items: readonly T[]; active: unknown; back: boolean }): T | null {
  const { items, active, back } = o;
  if (!items.length) return null;
  const first = items[0];
  const last = items[items.length - 1];
  const at = items.indexOf(active as T);
  if (at < 0) return back ? last : first;
  if (back && at === 0) return last;
  if (!back && at === items.length - 1) return first;
  return null;
}

/** The parts of a key event bindFocusTrap reads. */
export type TrapEvent = { key?: string; shiftKey?: boolean; defaultPrevented: boolean; preventDefault(): void };

/** Holds the keyboard inside an open modal panel (the phone's drawer of conversations):
 *  Tab and Shift+Tab go round its controls (trapTab) and never reach the page behind it.
 *  Heard on the window as the key bubbles, so a control that uses Tab itself (and marks it
 *  used) keeps it. A panel with nothing to focus, which is what a panel hidden by the
 *  layout looks like, does not hold the keyboard. Returns the cleanup, for a React effect.
 *
 *  `items` is read at each key press, as the panel's controls come and go (a rename box, a
 *  conversation's menu). */
export function bindFocusTrap<T>(
  target: ListenerTarget<TrapEvent>,
  o: { items: () => readonly T[]; active: () => unknown; focus: (el: T) => void },
): () => void {
  const onKey = (e: TrapEvent) => {
    if (e.key !== "Tab" || e.defaultPrevented) return;
    const to = trapTab({ items: o.items(), active: o.active(), back: !!e.shiftKey });
    if (to === null) return;
    e.preventDefault();
    o.focus(to);
  };
  target.addEventListener("keydown", onKey);
  return () => target.removeEventListener("keydown", onKey);
}
