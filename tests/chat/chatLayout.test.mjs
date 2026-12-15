// The AI chat's layout decisions (src/components/ai/chatLayout.ts): where the composer sits,
// which trust badge an answer earns, when follow-up chips show, and the lines of text built
// from data. Every expectation built from a date uses the same locale calls the code does,
// so the tests pass in any locale and timezone.
// Run: npm run test:chat
import test from "node:test";
import assert from "node:assert/strict";
import {
  CENTRED_MEDIA, STATUS_GAP_MS, TABBABLE, TEXTAREA_MAX_FLOATER_PX, TEXTAREA_MAX_PAGE_PX,
  answerAnnouncement, bindFocusTrap, bindMenuDismiss, composerPlacement, COVERS_MAX, coversLine, ctxLine, evidenceViews, firstSentence,
  launcherUnread, narrowColumns, partialNotice, placeholderFor, rowsShown, showFollowUps, showThinkingLine, sourcesLine,
  stamp, starterLabel, statusDelay, trapTab, trustBadge, trustLine,
} from "../../src/components/ai/chatLayout.ts";
import { escEndsConversation } from "../../src/utils/voice/focus.ts";
import { escCancelsDictation } from "../../src/utils/voice/dictation.ts";
import { readFileSync } from "node:fs";

// ── composerPlacement ────────────────────────────────────────────────────────────────

const emptyRoomyPage = { variant: "page", hasMessages: false, loadingHistory: false, roomy: true };

test("the empty full page centres its composer when the window is roomy", () => {
  assert.equal(composerPlacement(emptyRoomyPage), "centred");
});

test("the composer is docked in the pop-up, with messages, while loading, and in a small window", () => {
  assert.equal(composerPlacement({ ...emptyRoomyPage, variant: "floater" }), "docked");
  assert.equal(composerPlacement({ ...emptyRoomyPage, hasMessages: true }), "docked");
  assert.equal(composerPlacement({ ...emptyRoomyPage, loadingHistory: true }), "docked");
  assert.equal(composerPlacement({ ...emptyRoomyPage, roomy: false }), "docked");
});

test("roomy means wide and tall: a phone in landscape is not", () => {
  assert.match(CENTRED_MEDIA, /min-width:\s*768px/);
  assert.match(CENTRED_MEDIA, /min-height:\s*640px/);
  assert.ok(TEXTAREA_MAX_PAGE_PX > TEXTAREA_MAX_FLOATER_PX);
});

// ── trustBadge ───────────────────────────────────────────────────────────────────────

test("each checked state earns its badge", () => {
  assert.equal(trustBadge({ verified: "canonical" }), "dashboard");
  assert.equal(trustBadge({ verified: "ok" }), "checked");
  assert.equal(trustBadge({ verified: "corrected" }), "checked-corrected");
});

test("a flagged or unknown answer earns no badge", () => {
  assert.equal(trustBadge({ verified: "flagged" }), null);
  assert.equal(trustBadge({ verified: null }), null);
  assert.equal(trustBadge({}), null);
});

test("a failed turn never shows a badge, whatever it says was checked", () => {
  for (const verified of ["canonical", "ok", "corrected", "flagged", null, undefined]) {
    assert.equal(trustBadge({ verified, error: true }), null, String(verified));
  }
});

// ── showFollowUps ────────────────────────────────────────────────────────────────────

const doneLatest = { isLast: true, streaming: false, busy: false, hasOptions: true };

test("follow-ups show under the latest finished answer that has some", () => {
  assert.equal(showFollowUps(doneLatest), true);
});

test("follow-ups hide on older turns, while writing, while busy, and when there are none", () => {
  assert.equal(showFollowUps({ ...doneLatest, isLast: false }), false);
  assert.equal(showFollowUps({ ...doneLatest, streaming: true }), false);
  assert.equal(showFollowUps({ ...doneLatest, busy: true }), false);
  assert.equal(showFollowUps({ ...doneLatest, hasOptions: false }), false);
});

// ── showThinkingLine ─────────────────────────────────────────────────────────────────

const typedTurn = { isLast: true, busy: true, answerStarted: false, voiceTurn: false };

test("the thinking line shows under the latest question until its answer starts", () => {
  assert.equal(showThinkingLine(typedTurn), true);
  assert.equal(showThinkingLine({ ...typedTurn, answerStarted: true }), false, "the writing is the progress");
  assert.equal(showThinkingLine({ ...typedTurn, busy: false }), false);
  assert.equal(showThinkingLine({ ...typedTurn, isLast: false }), false);
});

test("a spoken question shows one thinking indicator, the bar's, not the chat's too", () => {
  assert.equal(showThinkingLine({ ...typedTurn, voiceTurn: true }), false);
});

// ── stamp ────────────────────────────────────────────────────────────────────────────

const time = (ms) => new Date(ms).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
const day = (ms) => new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "short" });

test("a question asked today shows the time alone", () => {
  const now = new Date(2026, 10, 28, 15, 0).getTime();
  const asked = new Date(2026, 10, 28, 9, 41).getTime();
  assert.equal(stamp(asked, now), time(asked));
});

test("a question from another day shows its date and time", () => {
  const now = new Date(2026, 10, 28, 15, 0).getTime();
  const asked = new Date(2026, 10, 25, 9, 41).getTime();
  const out = stamp(asked, now);
  assert.ok(out.includes(day(asked)), out);
  assert.ok(out.includes(time(asked)), out);
});

test("no time gives no stamp", () => {
  assert.equal(stamp(0, Date.now()), "");
  assert.equal(stamp(undefined, Date.now()), "");
});

// ── ctxLine, starterLabel, placeholderFor ────────────────────────────────────────────

test("the page line joins what is known and skips the rest", () => {
  assert.equal(ctxLine({ label: "Formulary compliance", monthLabel: "Aug-26", hospital: "All Hospitals" }),
    "Formulary compliance · Aug-26 · All Hospitals");
  assert.equal(ctxLine({ label: "Spend analysis", hospital: "" }), "Spend analysis");
  assert.equal(ctxLine({}), "");
});

test("a starter's accessible name holds its title and its question", () => {
  const label = starterLabel("Expiry risk", "How much stock is expiring in 90 days?");
  assert.ok(label.includes("Expiry risk"));
  assert.ok(label.includes("How much stock is expiring in 90 days?"));
});

test("the placeholder follows the conversation and the page", () => {
  assert.equal(placeholderFor({ hasMessages: true, pageLabel: "Formulary compliance · Doctors" }), "Ask a follow-up…");
  assert.equal(placeholderFor({ hasMessages: false, pageLabel: "Formulary compliance · Doctors" }), "Ask about formulary compliance…");
  const empty = placeholderFor({ hasMessages: false, pageLabel: null });
  assert.equal(empty, "Ask away, or start with a suggestion…");
  // the suggestions are under the composer when it is centred and above it when docked
  assert.doesNotMatch(empty, /above|below/);
});

// ── bindMenuDismiss (Export and a conversation's ⋯ menu) ─────────────────────────────

/** A stand-in for `window` that records how each listener was added. */
function fakeWindow() {
  const target = new EventTarget();
  const added = [];
  return {
    added,
    // Node's EventTarget wants the capture flag as an options object, as browsers also accept.
    addEventListener(type, fn, capture) { added.push({ type, capture: !!capture }); target.addEventListener(type, fn, { capture: !!capture }); },
    removeEventListener(type, fn, capture) { target.removeEventListener(type, fn, { capture: !!capture }); },
    dispatch(type, props) {
      const e = new Event(type, { cancelable: true });
      for (const [k, v] of Object.entries(props)) Object.defineProperty(e, k, { value: v });
      target.dispatchEvent(e);
      return e;
    },
  };
}

function openMenu(inside = () => false) {
  const win = fakeWindow();
  const closes = [];
  const unbind = bindMenuDismiss(win, { inside, close: (refocus) => closes.push(refocus) });
  return { win, closes, unbind };
}

test("Esc closes an open menu wherever the focus is, and hands focus back to the trigger", () => {
  const { win, closes } = openMenu();
  const e = win.dispatch("keydown", { key: "Escape" });
  assert.deepEqual(closes, [true]);
  assert.equal(e.defaultPrevented, true);
});

test("Esc is heard in the capture phase, before the voice conversation's listener", () => {
  const { win } = openMenu();
  assert.deepEqual(win.added.find((a) => a.type === "keydown"), { type: "keydown", capture: true });
});

test("the Esc that closes a menu does not also end a running conversation", () => {
  // Safari after a mouse click: focus on the page body, last press in the chat. Without
  // the menu this Esc would end the conversation; with the menu open it closes only that.
  const body = {};
  const root = { contains: () => false };
  const { win } = openMenu();
  const e = win.dispatch("keydown", { key: "Escape" });
  assert.equal(escEndsConversation(e, body, root, body, true), false);
});

test("one Esc closes one menu: a key another menu already used is left alone", () => {
  const { win, closes } = openMenu();
  bindMenuDismiss(win, { inside: () => false, close: (refocus) => closes.push(`second:${refocus}`) });
  win.dispatch("keydown", { key: "Escape" });
  assert.deepEqual(closes, [true]);
});

test("other keys leave the menu open", () => {
  const { win, closes } = openMenu();
  const e = win.dispatch("keydown", { key: "Enter" });
  assert.deepEqual(closes, []);
  assert.equal(e.defaultPrevented, false);
});

test("a press outside closes the menu and leaves focus where it landed; a press inside does not", () => {
  const menuNode = {};
  const { win, closes } = openMenu((node) => node === menuNode);
  win.dispatch("mousedown", { target: menuNode });
  assert.deepEqual(closes, []);
  win.dispatch("mousedown", { target: {} });
  assert.deepEqual(closes, [false]);
});

test("once the menu closes it stops listening", () => {
  const { win, closes, unbind } = openMenu();
  unbind();
  const e = win.dispatch("keydown", { key: "Escape" });
  win.dispatch("mousedown", { target: {} });
  assert.deepEqual(closes, []);
  assert.equal(e.defaultPrevented, false);
});

/** A stand-in for `window` that runs the two phases as a browser does for a key pressed on
 *  an element: every capture listener first, then every bubbling one, whatever order they
 *  were added in. */
function phasedWindow() {
  const phases = { capture: [], bubble: [] };
  return {
    addEventListener(type, fn, capture) { phases[capture ? "capture" : "bubble"].push({ type, fn }); },
    removeEventListener(type, fn, capture) {
      const list = phases[capture ? "capture" : "bubble"];
      const i = list.findIndex((l) => l.type === type && l.fn === fn);
      if (i >= 0) list.splice(i, 1);
    },
    dispatch(type, props) {
      const e = { ...props, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
      for (const l of [...phases.capture, ...phases.bubble]) if (l.type === type) l.fn(e);
      return e;
    },
  };
}

test("the Esc that closes a menu does not also cancel a dictation; the next Esc does", () => {
  const win = phasedWindow();
  const cancels = [];
  // VoiceButton's listener: on the window, bubbling, added first (the recording began
  // before the menu was opened).
  win.addEventListener("keydown", (e) => { if (escCancelsDictation(e)) { e.preventDefault(); cancels.push(e.key); } });
  const closes = [];
  const unbind = bindMenuDismiss(win, { inside: () => false, close: (refocus) => closes.push(refocus) });
  win.dispatch("keydown", { key: "Escape" });
  assert.deepEqual(closes, [true]);
  assert.deepEqual(cancels, [], "the recording carries on");
  unbind(); // the menu has closed
  win.dispatch("keydown", { key: "Escape" });
  assert.deepEqual(cancels, ["Escape"]);
});

// ── trapTab and bindFocusTrap (the phone's drawer of conversations) ───────────────────

const ITEMS = ["new-chat", "first-row", "last-row"];

test("Tab past the last control goes back to the first, and Shift+Tab before the first to the last", () => {
  assert.equal(trapTab({ items: ITEMS, active: "last-row", back: false }), "new-chat");
  assert.equal(trapTab({ items: ITEMS, active: "new-chat", back: true }), "last-row");
});

test("moves that stay inside the panel are left to the browser", () => {
  assert.equal(trapTab({ items: ITEMS, active: "new-chat", back: false }), null);
  assert.equal(trapTab({ items: ITEMS, active: "first-row", back: false }), null);
  assert.equal(trapTab({ items: ITEMS, active: "first-row", back: true }), null);
  assert.equal(trapTab({ items: ITEMS, active: "last-row", back: true }), null);
});

test("from outside the panel Tab comes in at its first control, Shift+Tab at its last", () => {
  assert.equal(trapTab({ items: ITEMS, active: "page-body", back: false }), "new-chat");
  assert.equal(trapTab({ items: ITEMS, active: null, back: true }), "last-row");
});

test("one control: Tab and Shift+Tab both stay on it", () => {
  assert.equal(trapTab({ items: ["only"], active: "only", back: false }), "only");
  assert.equal(trapTab({ items: ["only"], active: "only", back: true }), "only");
});

test("a panel with nothing to focus (hidden by the layout) does not hold the keyboard", () => {
  assert.equal(trapTab({ items: [], active: "page-body", back: false }), null);
});

/** An open drawer with ITEMS and focus on `at`; `focused` records where the trap sent it. */
function openDrawer(at, items = ITEMS) {
  const win = phasedWindow();
  const focused = [];
  const state = { at };
  const unbind = bindFocusTrap(win, { items: () => items, active: () => state.at, focus: (el) => focused.push(el) });
  return { win, focused, state, unbind };
}

test("the trap wraps Tab inside the drawer and keeps the key from the page", () => {
  const { win, focused, state } = openDrawer("last-row");
  const e = win.dispatch("keydown", { key: "Tab", shiftKey: false });
  assert.deepEqual(focused, ["new-chat"]);
  assert.equal(e.defaultPrevented, true);
  state.at = "new-chat";
  const back = win.dispatch("keydown", { key: "Tab", shiftKey: true });
  assert.deepEqual(focused, ["new-chat", "last-row"]);
  assert.equal(back.defaultPrevented, true);
});

test("a Tab that stays inside, another key, or a Tab already used, is left alone", () => {
  const { win, focused } = openDrawer("new-chat");
  assert.equal(win.dispatch("keydown", { key: "Tab", shiftKey: false }).defaultPrevented, false);
  assert.equal(win.dispatch("keydown", { key: "ArrowDown" }).defaultPrevented, false);
  const used = phasedWindow();
  used.addEventListener("keydown", (e) => e.preventDefault(), true);
  const moved = [];
  bindFocusTrap(used, { items: () => ITEMS, active: () => "last-row", focus: (el) => moved.push(el) });
  used.dispatch("keydown", { key: "Tab" });
  assert.deepEqual(focused, []);
  assert.deepEqual(moved, []);
});

test("the trap reads the drawer's controls at each press, and lets go when it closes", () => {
  const items = ["new-chat"];
  const { win, focused, unbind } = openDrawer("new-chat", items);
  items.push("rename-box");
  win.dispatch("keydown", { key: "Tab", shiftKey: true });
  assert.deepEqual(focused, ["rename-box"]);
  unbind();
  assert.equal(win.dispatch("keydown", { key: "Tab", shiftKey: true }).defaultPrevented, false);
  assert.deepEqual(focused, ["rename-box"]);
});

test("the trap counts what Tab can reach, and skips what it cannot", () => {
  for (const sel of ["a[href]", "button:not([disabled])", "input:not([disabled])", "textarea:not([disabled])", "[tabindex]:not([tabindex='-1'])"]) {
    assert.ok(TABBABLE.split(", ").includes(sel), sel);
  }
});

// ── Unlayered stylesheets never set display ──────────────────────────────────────────

// The chat's stylesheets are plain <style> tags, outside any cascade layer, so they beat
// Tailwind's utilities (which v4 puts in @layer utilities) whatever the specificity. A
// `display` in one of their class rules silently overrides an `md:hidden` on the same
// element: the full page's phone-only header buttons showed at every width that way.
// Only rules for elements no markup class can reach (markdown output, a pseudo-element)
// may set it.
const DISPLAY_ALLOWED = new Set([".ai-caret > *:last-child::after"]);

test("the chat's own stylesheets leave display to the markup's utilities", () => {
  const files = ["baseStyles.ts", "chatStyles.ts", "AiSessions.tsx"];
  for (const f of files) {
    const src = readFileSync(new URL(`../../src/components/ai/${f}`, import.meta.url), "utf8");
    const sheets = [...src.matchAll(/_CSS = `([\s\S]*?)`;/g)].map((m) => m[1]);
    assert.ok(sheets.length > 0, `${f}: no stylesheet found`);
    for (const m of sheets.join("\n").replace(/\$\{[^}]*\}/g, "X").matchAll(/([^{};]+)\{([^{}]*)\}/g)) {
      if (!/(^|[\s;])display\s*:/.test(m[2])) continue;
      const selector = m[1].replace(/\/\*[\s\S]*?\*\//g, "").trim();
      assert.ok(DISPLAY_ALLOWED.has(selector), `${f}: "${selector}" sets display`);
    }
  }
});

// ── The sources line ─────────────────────────────────────────────────────────────────

test("the sources line says how far the figures were checked, how many queries and how much is shown", () => {
  const { trust, parts } = sourcesLine({ verified: "ok", queries: 2, note: "Showing top 50 of 214 rows." });
  assert.equal([trust.text, ...parts].join(" · "), "Figures checked · 2 queries · Top 50 of 214 rows");
  assert.equal(trust.tone, "good");
  assert.deepEqual(sourcesLine({ verified: "canonical", queries: 1 }).parts, ["1 query"]);
  assert.equal(sourcesLine({ verified: "canonical", queries: 1 }).trust.text, "Same as your dashboard");
});

test("a flagged answer says so in the watch tone; a failed or unchecked one claims nothing", () => {
  assert.deepEqual([trustLine({ verified: "flagged" }).tone, trustLine({ verified: "flagged" }).text], ["watch", "Not every figure checked"]);
  assert.equal(trustLine({ verified: "ok", error: true }), null);
  assert.equal(trustLine({ verified: null }), null, "an answer saved before checks existed");
  assert.deepEqual(sourcesLine({ queries: 0 }), { trust: null, parts: [] });
});

test("only a 'top N of M rows' note moves to the sources line", () => {
  assert.equal(rowsShown("Showing the first 40 of 1,212 rows."), "Top 40 of 1,212 rows");
  assert.equal(rowsShown("No catalog match — try a looser name."), null);
  assert.equal(rowsShown(undefined), null);
});

test("Covers: the answer's filters, without the ranking's first entry", () => {
  assert.equal(coversLine("top 50 vendors by spend; FY 2026-27; all hospitals; #1 = Vendor 1"), "top 50 vendors by spend · FY 2026-27 · all hospitals");
  assert.equal(coversLine(undefined), "");
});

test("Covers reads the assistant's scope note as words, never as its working", () => {
  // The model's own scope, as the orchestrator's present() asks for it.
  assert.equal(coversLine("category = M065-INJECTIONS (injection drugs)"), "category M065-INJECTIONS (injection drugs)");
  assert.equal(coversLine("vendor = Vendor 1"), "vendor Vendor 1");
  assert.equal(coversLine("material 101313 Item A"), "material 101313 Item A");
  assert.equal(coversLine("vendors ranked by price inconsistency; #1 = Vendor 2"), "vendors ranked by price inconsistency");
  // A KPI answer's hint: "label — plant — category — k=v, k=v", company-wide when nothing narrowed it.
  assert.equal(coversLine("Formulary compliance — month=Aug-26, view=hospital (company-wide)"), "Formulary compliance · month Aug-26 · view hospital · all hospitals");
  assert.equal(coversLine("Drug spend — Unit A — M065-INJECTIONS — material_group='M065'"), "Drug spend · Unit A · M065-INJECTIONS · material group M065");
  // The SQL fallback is the assistant's working: the Sources show the queries.
  assert.equal(coversLine("previous query used sales filtered on: plant = 'HC01' AND month >= '2026-04-01'"), "");
  assert.equal(coversLine("previous filters: plant IN ('HC01','HC02')"), "");
  assert.equal(coversLine("top 10 items; plant IN ('HC01','HC02')"), "top 10 items", "a piece of SQL is left out");
});

test("Covers stops at a filter's end before COVERS_MAX characters", () => {
  const long = Array.from({ length: 12 }, (_, i) => `filter number ${i + 1} on the answer`).join("; ");
  const line = coversLine(long);
  assert.ok(line.length <= COVERS_MAX + 2, `${line.length} characters`);
  assert.match(line, /^filter number 1 on the answer · .* …$/);
  assert.doesNotMatch(line, /filter number 12/);
  const one = coversLine("x".repeat(300));
  assert.equal(one.length, COVERS_MAX);
  assert.ok(one.endsWith("…"));
});

// ── The evidence card ────────────────────────────────────────────────────────────────

test("the evidence switch reads Chart | Table, chart first; several charts get a word each", () => {
  assert.deepEqual(evidenceViews([["bar"]], 1).map((v) => v.label), ["Chart", "Table"]);
  assert.deepEqual(evidenceViews([], 1).map((v) => v.label), ["Table"]);
  assert.deepEqual(evidenceViews([["bar"], ["pie"], ["bar", "scatter"]], 1).map((v) => v.label), ["Bar", "Share", "Bar 2", "Table"]);
});

test("a narrow table pins the name with its code under it, and puts the measure next", () => {
  // vendor code (id) · vendor (text) · spend (inr) · share (pct) · POs (num), measure = spend
  assert.deepEqual(narrowColumns({ kinds: ["id", "text", "inr", "pct", "num"], hasCode: true, measure: 2 }), { lead: 1, sub: 0, rest: [2, 3, 4] });
  // no name column: the code leads alone
  assert.deepEqual(narrowColumns({ kinds: ["id", "inr", "num"], hasCode: true, measure: 1 }), { lead: 0, sub: null, rest: [1, 2] });
  // no code: the first text column leads, the measure follows it
  assert.deepEqual(narrowColumns({ kinds: ["num", "text", "inr"], hasCode: false, measure: 2 }), { lead: 1, sub: null, rest: [2, 0] });
});

test("a part that failed is said in plain words, the reference set apart", () => {
  assert.deepEqual(partialNotice("A chart for this answer couldn't be drawn. (ref 3fa1c2d9)", { hasTable: true }),
    { title: "The chart couldn't be drawn.", body: "The table has the same figures.", ref: "3fa1c2d9" });
  assert.equal(partialNotice("A chart for this answer couldn't be drawn. (ref 3fa1c2d9)", { hasTable: false }).body, "The figures are in the answer above.");
  const other = partialNotice("Part of this answer couldn't be completed, so a chart or table may be missing. (ref ab12)", { hasTable: false });
  assert.equal(other.title, "Part of this answer couldn't be completed, so a chart or table may be missing.");
  assert.equal(other.ref, "ab12");
});

// ── What a screen reader hears ───────────────────────────────────────────────────────

test("the status region says a new step at most every two seconds", () => {
  assert.equal(STATUS_GAP_MS, 2000);
  assert.equal(statusDelay(0, 10_000), 0);
  assert.equal(statusDelay(10_000, 10_500), 1500);
  assert.equal(statusDelay(10_000, 12_000), 0);
});

test("a finished answer is announced with its first sentence, not its markdown or caveat", () => {
  const md = "⚠️ _Some figures could not be checked._\n\nYour top vendor is **Vendor 1 at ₹12.88 Cr**, 10.9% of spend. The top five take 36.8%.";
  assert.equal(firstSentence(md), "Your top vendor is Vendor 1 at ₹12.88 Cr, 10.9% of spend.");
  assert.equal(answerAnnouncement({ text: md }), "Answer ready. Your top vendor is Vendor 1 at ₹12.88 Cr, 10.9% of spend.");
  assert.match(answerAnnouncement({ text: "⚠️ Sorry — something went wrong. Please try again.", error: true }), /^No answer\. /);
});

// ── The pop-up's launcher ────────────────────────────────────────────────────────────

test("the launcher's dot shows when an answer finishes while the pop-up is closed, until it opens", () => {
  assert.equal(launcherUnread({ unread: false, wasBusy: true, busy: false, open: false }), true);
  assert.equal(launcherUnread({ unread: true, wasBusy: false, busy: false, open: false }), true);
  assert.equal(launcherUnread({ unread: true, wasBusy: false, busy: false, open: true }), false);
  assert.equal(launcherUnread({ unread: false, wasBusy: true, busy: false, open: true }), false, "read as it lands");
  assert.equal(launcherUnread({ unread: false, wasBusy: false, busy: true, open: false }), false);
});
