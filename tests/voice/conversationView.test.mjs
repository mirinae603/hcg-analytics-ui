// What the chat shows of a hands-free conversation, whichever kind runs
// (src/utils/voice/conversationView.ts): the standard conversation's view, and the screen
// reader's announcements over either kind. The live view is tested with its state machine
// (liveConversation.test.mjs). Run: npm run test:voice
import test from "node:test";
import assert from "node:assert/strict";
import { initialState, reduce, phaseLabel } from "../../src/utils/voice/conversation.ts";
import { fallbackView, nextAnnouncement, NO_ANNOUNCEMENT, SPEECH_OFF_NOTE } from "../../src/utils/voice/conversationView.ts";
import { initialLiveState, liveView, reduce as liveReduce } from "../../src/utils/voice/liveConversation.ts";

function play(state, ...events) {
  let s = state;
  for (const e of events) s = reduce(s, typeof e === "function" ? e(s) : e).state;
  return s;
}
const talk = (o = {}) => ({ type: "TALK", speechOn: true, activeId: "s1", busy: false, composerHasText: false, ...o });
const micReady = (s) => ({ type: "MIC_READY", conv: s.conv });
const listening = (o) => play(initialState(), talk(o), micReady);
const capturing = () => play(listening(), { type: "VAD_START", now: 10_000 });
const thinking = (o) => play(listening(o), { type: "VAD_START", now: 10_000 }, { type: "VAD_END", frames: [new Float32Array(320)] },
  (s) => ({ type: "TRANSCRIBED", conv: s.conv, clip: s.clip, text: "what were sales last month" }),
  (s) => ({ type: "PHRASE_DONE", conv: s.conv, name: "chime", now: 11_000 }));
const answered = (o, audio = true) => play(thinking(o),
  (s) => ({ type: "SPEECH", conv: s.conv, turn: s.turn, text: "Sales were up.", token: audio ? "v1.a.b" : undefined, audio }));
const audible = () => play(answered(), (s) => ({ type: "AUDIO_STARTED", conv: s.conv, turn: s.turn }));

test("idle: nothing shown, nothing announced", () => {
  const v = fallbackView(initialState());
  assert.equal(v.active, false);
  assert.equal(v.label, "");
  assert.equal(v.caption, "");
  assert.equal(v.notice, null);
  assert.equal(nextAnnouncement(NO_ANNOUNCEMENT, v), NO_ANNOUNCEMENT);
});

test("the standard view carries the state machine's own label, Stop and turn", () => {
  for (const s of [listening(), capturing(), thinking(), answered(), audible()]) {
    const v = fallbackView(s);
    assert.equal(v.active, true);
    assert.equal(v.label, phaseLabel(s));
  }
  assert.equal(fallbackView(listening()).indicator, "meter");
  assert.equal(fallbackView(capturing()).indicator, "meter-hot");
  assert.equal(fallbackView(thinking()).indicator, "dot");
  assert.equal(fallbackView(thinking()).thinking, true);
  assert.equal(fallbackView(thinking()).ownTurn, true);
  assert.equal(fallbackView(thinking()).canStop, true);
  assert.equal(fallbackView(listening()).canStop, false);
  assert.equal(fallbackView(answered()).indicator, "dot", "its voice is still being made");
  assert.equal(fallbackView(audible()).indicator, "dot-speaking");
  assert.equal(fallbackView(play(listening(), { type: "COMPOSER", hasText: true })).indicator, "dot", "paused while typing");
});

test("the caption shows once the reply can be heard; with spoken replies off it shows at once, for the reader too", () => {
  assert.equal(fallbackView(answered()).caption, "");
  assert.equal(fallbackView(audible()).caption, "Sales were up.");
  assert.equal(fallbackView(audible()).unspoken, "", "a spoken reply is heard, not read");
  const off = answered({ speechOn: false }, false);
  assert.equal(fallbackView(off).caption, "Sales were up.");
  assert.equal(fallbackView(off).unspoken, "Sales were up.");
  assert.equal(fallbackView(listening({ speechOn: false })).caption, SPEECH_OFF_NOTE);
});

test("the standard view's notice is how it ended", () => {
  const ended = play(listening(), { type: "END", reason: "user" });
  assert.equal(fallbackView(ended).active, false);
  assert.deepEqual(fallbackView(ended).notice, { kind: "info", text: "Conversation ended." });
  assert.equal(fallbackView(ended).note, "");
});

test("a new kind of moment is announced with its label; the same kind is the same object", () => {
  const first = nextAnnouncement(NO_ANNOUNCEMENT, fallbackView(listening()));
  assert.deepEqual(first, { key: "open", text: "Listening…" });
  assert.equal(nextAnnouncement(first, fallbackView(capturing())), first, "hearing the user says nothing");
  const t = nextAnnouncement(first, fallbackView(thinking()));
  assert.deepEqual(t, { key: "thinking", text: "Thinking…" });
});

test("the live view is announced the same way", () => {
  let s = liveReduce(initialLiveState(), { type: "TALK", composerHasText: false }).state;
  const a = nextAnnouncement(NO_ANNOUNCEMENT, liveView(s));
  assert.deepEqual(a, { key: "starting", text: "Connecting…" });
  s = liveReduce(s, { type: "READY", conv: s.conv, now: 1, idleS: 120, maxS: 900 }).state;
  assert.equal(nextAnnouncement(a, liveView(s)), a, "still connecting until the mic opens");
  s = liveReduce(s, { type: "MIC_READY", conv: s.conv }).state;
  const b = nextAnnouncement(a, liveView(s));
  assert.deepEqual(b, { key: "open", text: "Listening" });
  s = liveReduce(s, { type: "PLAYING", conv: s.conv }).state;
  assert.equal(nextAnnouncement(b, liveView(s)), b, "the assistant speaking is heard, not announced");
  s = liveReduce(s, { type: "PLAYBACK_IDLE", conv: s.conv }).state;
  assert.equal(nextAnnouncement(b, liveView(s)), b, "back to listening is the same moment");
});
