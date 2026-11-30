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
