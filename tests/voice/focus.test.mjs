// Where the keyboard is, and where it goes, around a hands-free conversation
// (src/utils/voice/focus.ts): Esc ends a conversation only when it was meant for the chat,
// and focus lands on a control rather than the top of the page when one starts or ends.
// Run: npm run test:voice
import test from "node:test";
import assert from "node:assert/strict";
import { escEndsConversation, focusAfterConversation, focusLost } from "../../src/utils/voice/focus.ts";

// ── a pretend page ───────────────────────────────────────────────────────────────────

const body = { name: "body" };
const textarea = { name: "composer textarea" };
const endButton = { name: "End" };
const drawer = { name: "dashboard drawer" };
/** The chat's root: holds the composer and the bar, not the dashboard. */
const chat = { contains: (n) => n === textarea || n === endButton };

const esc = (o = {}) => ({ key: "Escape", defaultPrevented: false, ...o });

// ── focusLost ────────────────────────────────────────────────────────────────────────

test("focus is lost when it is on the page body or nowhere, not when the user put it somewhere", () => {
  assert.equal(focusLost(body, body), true, "where it falls when the focused button is removed");
  assert.equal(focusLost(null, body), true);
  assert.equal(focusLost(undefined, body), true);
  assert.equal(focusLost(textarea, body), false);
  assert.equal(focusLost(drawer, body), false);
});

// ── Esc ──────────────────────────────────────────────────────────────────────────────

test("Esc in the chat ends the conversation, wherever the last click was", () => {
  for (const pressedInChat of [true, false]) {
    assert.equal(escEndsConversation(esc(), textarea, chat, body, pressedInChat), true);
    assert.equal(escEndsConversation(esc(), endButton, chat, body, pressedInChat), true);
  }
});

test("Esc with focus lost after a click in the chat ends it: the user's last place was the chat", () => {
  // A click on the answer text, or a button on Safari, which never focuses buttons.
  assert.equal(escEndsConversation(esc(), body, chat, body, true), true);
  assert.equal(escEndsConversation(esc(), null, chat, body, true), true);
});

test("Esc with focus on the body after a click outside the chat leaves the conversation running", () => {
  // A chart slice pins a drill panel, or a row opens a drawer: neither takes focus, so it
  // stays on the body, and this Esc is for the panel.
  assert.equal(escEndsConversation(esc(), body, chat, body, false), false);
  assert.equal(escEndsConversation(esc(), null, chat, body, false), false);
});

test("Esc elsewhere on the page closes that and leaves the conversation running", () => {
  for (const pressedInChat of [true, false]) {
    assert.equal(escEndsConversation(esc(), drawer, chat, body, pressedInChat), false);
    assert.equal(escEndsConversation(esc(), drawer, null, body, pressedInChat), false, "no chat root to be inside");
  }
});

test("Esc another handler already used (the @ menu) is left alone, even in the chat", () => {
  assert.equal(escEndsConversation(esc({ defaultPrevented: true }), textarea, chat, body, true), false);
  assert.equal(escEndsConversation(esc({ defaultPrevented: true }), body, chat, body, true), false);
});

test("other keys never end it", () => {
  for (const key of ["Enter", " ", "Esc", "Tab", "q"]) {
    assert.equal(escEndsConversation(esc({ key }), textarea, chat, body, true), false, JSON.stringify(key));
    assert.equal(escEndsConversation(esc({ key }), body, chat, body, true), false, JSON.stringify(key));
  }
});

// ── after a conversation ─────────────────────────────────────────────────────────────

test("when a conversation ends, focus goes back to Talk when it can be pressed", () => {
  assert.equal(focusAfterConversation({ talkShown: true, talkEnabled: true, hoverPointer: true }), "talk");
  assert.equal(focusAfterConversation({ talkShown: true, talkEnabled: true, hoverPointer: false }), "talk", "a phone too: no keyboard pops up");
});

test("otherwise to the composer, but never on a phone, where it would pop the keyboard over the answer", () => {
  // Talk is disabled while an answer that was left to finish is still being written.
  assert.equal(focusAfterConversation({ talkShown: true, talkEnabled: false, hoverPointer: true }), "composer");
  assert.equal(focusAfterConversation({ talkShown: false, talkEnabled: false, hoverPointer: true }), "composer");
  assert.equal(focusAfterConversation({ talkShown: true, talkEnabled: false, hoverPointer: false }), null);
  assert.equal(focusAfterConversation({ talkShown: false, talkEnabled: false, hoverPointer: false }), null);
});
