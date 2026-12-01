// The live conversation's state machine (src/utils/voice/liveConversation.ts): connecting,
// talking over the assistant, Stop and End, how it ends when the server ends it, and when it
// falls back to the standard conversation (and when that sticks for the visit).
// Run: npm run test:voice
import test from "node:test";
import assert from "node:assert/strict";
import {
  afterDrop, afterFailure, durationWords, initialLiveState, liveView, reduce, wantsMic,
  HEALTHY, LIVE_LABELS, LIVE_LIMITS, LIVE_NOTICES,
} from "../../src/utils/voice/liveConversation.ts";
import { NOTICES } from "../../src/utils/voice/conversation.ts";

// ── helpers ──────────────────────────────────────────────────────────────────────────

const kinds = (effects) => effects.map((f) =>
  f.t === "post" ? `post:${f.frame}` : f.t === "timer" ? `timer:${f.name}` : f.t === "release" ? `release${f.handOver ? ":handOver" : ""}`
    : f.t === "closeTurns" ? `closeTurns:${f.how}` : f.t);

function play(state, ...events) {
  let step = { state, effects: [] };
  const all = [];
  for (const e of events) {
    step = reduce(step.state, typeof e === "function" ? e(step.state) : e);
    all.push(...step.effects);
  }
  return { ...step, all };
}

const talk = (composerHasText = false) => ({ type: "TALK", composerHasText });
const ready = (now = 1000) => (s) => ({ type: "READY", conv: s.conv, now, idleS: 120, maxS: 900 });
const micReady = (s) => ({ type: "MIC_READY", conv: s.conv });
const server = (msg) => (s) => ({ type: "SERVER", conv: s.conv, msg });
const closed = (code, now = 5000) => (s) => ({ type: "CLOSED", conv: s.conv, code, now });

const running = (on) => (s) => ({ type: "TURN_RUNNING", conv: s.conv, running: on });

const connecting = () => play(initialLiveState(), talk()).state;
const open = (...more) => play(initialLiveState(), talk(), ready(), micReady, ...more).state;

// ── connecting ───────────────────────────────────────────────────────────────────────

test("Talk connects and starts the connect clock", () => {
  const r = reduce(initialLiveState(), talk());
  assert.equal(r.state.phase, "connecting");
  assert.equal(r.state.conv, 1);
  assert.deepEqual(kinds(r.effects), ["connect", "timer:connect"]);
  assert.equal(r.effects[1].ms, LIVE_LIMITS.CONNECT_TIMEOUT_MS);
  assert.equal(liveView(r.state).label, LIVE_LABELS.connecting);
});

test("ready opens the mic; it is Listening only once the mic is open", () => {
  const r = play(initialLiveState(), talk(), ready(1234));
  assert.equal(r.state.phase, "open");
  assert.equal(r.state.readyAt, 1234);
  assert.deepEqual(kinds(r.effects), ["openMic"]);
  assert.equal(liveView(r.state).label, "Connecting…");
  const s = reduce(r.state, micReady(r.state)).state;
  assert.equal(liveView(s).label, "Listening");
  assert.equal(liveView(s).indicator, "meter");
});

test("a blocked mic ends the conversation with its message", () => {
  const s = play(initialLiveState(), talk(), ready()).state;
  const r = reduce(s, { type: "MIC_FAILED", conv: s.conv, message: "Microphone blocked." });
  assert.equal(r.state.phase, "ending");
  assert.deepEqual(r.state.notice, { kind: "error", text: "Microphone blocked." });
  assert.deepEqual(kinds(r.effects), ["post:end", "closeTurns:ended", "release", "timer:end"]);
});

test("every failure before ready falls back to the standard mode on the same context, quietly", () => {
  const cases = [
    [{ type: "CONNECT_TIMEOUT" }, "timeout"],
    [{ type: "CONNECT_FAILED" }, "connect"],
    [{ type: "SERVER", msg: { type: "unavailable", reason: "not_configured" } }, "unavailable"],
    [{ type: "CLOSED", code: 1006, now: 1 }, { close: 1006 }],
    [{ type: "CLOSED", code: 4401, now: 1 }, { close: 4401 }],
    [{ type: "CLOSED", code: 1011, now: 1 }, { close: 1011 }],
  ];
  for (const [e, cause] of cases) {
    const s = connecting();
    const r = reduce(s, { ...e, conv: s.conv });
    assert.equal(r.state.phase, "idle", e.type);
    assert.equal(r.state.notice, null, "the standard mode's own bar takes over");
    assert.deepEqual(kinds(r.effects), ["closeSocket", "release:handOver", "fallback"], e.type);
    assert.deepEqual(r.effects[2].cause, cause);
  }
});

test("a user who is not approved gets the reason, not a fallback that would fail too", () => {
  const r = reduce(connecting(), closed(4403)(connecting()));
  assert.equal(r.state.phase, "idle");
  assert.deepEqual(r.state.notice, { kind: "error", text: LIVE_NOTICES.notApproved });
  assert.ok(!kinds(r.effects).includes("fallback"));
});

test("the close that follows a refusal, and a late timeout, change nothing", () => {
  const s = connecting();
  const after = reduce(s, server({ type: "unavailable", reason: "busy" })(s)).state;
  assert.equal(reduce(after, closed(4503)(s)).state, after, "the old conversation's close");
  const o = open();
  assert.equal(reduce(o, { type: "CONNECT_TIMEOUT", conv: o.conv }).state, o);
});

// ── who is speaking ──────────────────────────────────────────────────────────────────

test("the assistant speaking shows Speaking with Stop; the user talking over it flushes at once", () => {
  const s = open({ type: "PLAYING", conv: 1 });
  assert.equal(liveView(s).label, "Speaking");
  assert.equal(liveView(s).indicator, "dot-speaking");
  assert.equal(liveView(s).canStop, true);
  const r = reduce(s, server({ type: "user_speaking" })(s));
  assert.deepEqual(kinds(r.effects), ["flush"]);
  assert.equal(r.state.speaking, false);
  assert.equal(liveView(r.state).label, "Listening");
  assert.equal(liveView(r.state).indicator, "meter-hot");
  assert.equal(reduce(r.state, server({ type: "user_stopped" })(r.state)).state.userSpeaking, false);
});

test("the last thing said is the caption, the user's marked as theirs", () => {
  let s = open();
  s = reduce(s, server({ type: "user_transcript", text: "  hello there " })(s)).state;
  assert.equal(liveView(s).caption, "You: hello there");
  s = reduce(s, server({ type: "assistant_transcript", reply: 1, text: "Hi! How can I help?" })(s)).state;
  assert.equal(liveView(s).caption, "Hi! How can I help?");
  assert.equal(reduce(s, server({ type: "user_transcript", text: "  " })(s)).state, s, "an empty transcript is nothing");
});

test("playback idle clears Speaking; a reply the server took back is dropped", () => {
  const s = open({ type: "PLAYING", conv: 1 });
  assert.equal(reduce(s, { type: "PLAYBACK_IDLE", conv: s.conv }).state.speaking, false);
  const r = reduce(s, server({ type: "playback_stop", reply: 3 })(s));
  assert.deepEqual(r.effects, [{ t: "drop", reply: 3 }]);
});

test("a data question running shows Thinking… and carries the chat's thinking", () => {
  const s = open(running(true));
  const v = liveView(s);
  assert.equal(v.label, "Thinking…");
  assert.equal(v.thinking, true);
  assert.equal(v.ownTurn, true);
  assert.equal(v.canStop, true);
  // nothing is said while it runs: Thinking… holds until the answer's audio plays
  const transcript = reduce(s, server({ type: "assistant_transcript", reply: 1, text: "Compliance was high." })(s)).state;
  assert.equal(liveView(transcript).label, "Thinking…");
  const heard = reduce(s, { type: "PLAYING", conv: s.conv }).state;
  assert.equal(liveView(heard).label, LIVE_LABELS.speaking);
  assert.equal(liveView(heard).thinking, false);
  const done = reduce(s, running(false)(s)).state;
  assert.equal(liveView(done).ownTurn, false);
  assert.equal(liveView(done).canStop, false);
});

test("the chat's turn ending after the conversation did changes nothing", () => {
  const s = open(running(true));
  const over = reduce(s, { type: "END", reason: "user" }).state;
  assert.equal(over.turnRunning, false);
  assert.equal(reduce(over, running(false)(s)).state, over);
  assert.equal(reduce(connecting(), running(true)(connecting())).state.turnRunning, false, "no turn before ready");
});

test("typing pauses it; the mic stays open and nothing else changes", () => {
  const s = open({ type: "COMPOSER", hasText: true });
  assert.equal(liveView(s).label, "Paused while you type");
  assert.equal(s.micReady, true);
  assert.equal(liveView(reduce(s, { type: "COMPOSER", hasText: false }).state).label, "Listening");
  // Typing remembered from before Talk.
  const typed = play(initialLiveState(), { type: "COMPOSER", hasText: true }, talk(true)).state;
  assert.equal(typed.composerHasText, true);
});

test("starting to type sends a moment of silence first, once, and only while open", () => {
  const s = open();
  const r = reduce(s, { type: "COMPOSER", hasText: true });
  assert.deepEqual(kinds(r.effects), ["pauseAudio"]);
  assert.deepEqual(reduce(r.state, { type: "COMPOSER", hasText: true }).effects, [], "still typing");
  assert.deepEqual(reduce(r.state, { type: "COMPOSER", hasText: false }).effects, [], "resuming sends the mic again");
  assert.deepEqual(reduce(connecting(), { type: "COMPOSER", hasText: true }).effects, []);
  assert.deepEqual(reduce(initialLiveState(), { type: "COMPOSER", hasText: true }).effects, []);
});

test("the silence outlasts the server's end-of-turn wait even after a part-filled piece", () => {
  // voice_live_session.VAD_SILENCE_MS = 500.
  assert.ok(LIVE_LIMITS.PAUSE_SILENCE_MS - LIVE_LIMITS.CHUNK_MS > 500);
});

test("typing while the server still hears the user shows the pause, not the hot meter", () => {
  const s = open(server({ type: "user_speaking" }), { type: "COMPOSER", hasText: true });
  const v = liveView(s);
  assert.equal(v.label, LIVE_LABELS.typing);
  assert.equal(v.indicator, "dot");
  assert.equal(liveView(open(server({ type: "user_speaking" }))).indicator, "meter-hot");
  assert.equal(liveView(open(running(true), { type: "COMPOSER", hasText: true })).label, LIVE_LABELS.thinking, "a running question still shows");
});

test("only an open conversation wants the mic it asked for; ending, a mic that opens late is closed", () => {
  const s = open();
  assert.equal(wantsMic(s, s.conv), true);
  assert.equal(wantsMic(s, s.conv - 1), false);
  assert.equal(wantsMic(connecting(), connecting().conv), false);
  const ending = reduce(s, { type: "END", reason: "user" }).state;
  assert.equal(ending.phase, "ending");
  assert.equal(ending.conv, s.conv, "still the same conversation while it ends");
  assert.equal(wantsMic(ending, s.conv), false);
  const over = reduce(ending, { type: "END_TIMEOUT", conv: ending.conv }).state;
  assert.equal(wantsMic(over, s.conv), false);
});

// ── Stop and End ─────────────────────────────────────────────────────────────────────

test("Stop flushes the player first, then tells the server", () => {
  const s = open({ type: "PLAYING", conv: 1 });
  const r = reduce(s, { type: "STOP" });
  assert.deepEqual(kinds(r.effects), ["flush", "post:stop"]);
  assert.equal(r.state.speaking, false);
  assert.equal(reduce(connecting(), { type: "STOP" }).effects.length, 0);
});

test("End tells the server, settles the chat's turn, frees the audio and waits briefly for the close", () => {
  const s = open(running(true));
  const r = reduce(s, { type: "END", reason: "user" });
  assert.equal(r.state.phase, "ending");
  assert.equal(liveView(r.state).label, "Ending…");
  assert.equal(liveView(r.state).canStop, false);
  assert.deepEqual(kinds(r.effects), ["post:end", "closeTurns:ended", "release", "timer:end"]);
  assert.equal(r.effects[3].ms, LIVE_LIMITS.END_GRACE_MS);
  // The server's ended, its close, or the grace running out: over, with "Conversation ended."
  for (const e of [server({ type: "ended", reason: "user" }), closed(1000), (st) => ({ type: "END_TIMEOUT", conv: st.conv })]) {
    const done = reduce(r.state, e(r.state)).state;
    assert.equal(done.phase, "idle");
    assert.deepEqual(done.notice, { kind: "info", text: NOTICES.ended });
  }
  assert.deepEqual(kinds(reduce(r.state, { type: "END_TIMEOUT", conv: r.state.conv }).effects), ["closeSocket"]);
  assert.equal(reduce(r.state, { type: "END", reason: "user" }).state, r.state, "a second End is nothing");
});

test("End while connecting closes at once; the mic going away ends with its own notice", () => {
  const r = reduce(connecting(), { type: "END", reason: "hidden" });
  assert.equal(r.state.phase, "idle");
  assert.deepEqual(kinds(r.effects), ["closeSocket", "release"]);
  const t = reduce(open(), { type: "END", reason: "track" });
  assert.deepEqual(t.state.notice, { kind: "error", text: NOTICES.micGone });
});

// ── how the server ends it ────────────────────────────────────────────────────────────

test("each ending the server names has its own notice", () => {
  const want = {
    idle: { kind: "info", text: "Conversation ended after 2 minutes of quiet." },
    max_length: { kind: "info", text: "Conversation ended after 15 minutes. Tap Talk to carry on." },
    replaced: { kind: "info", text: LIVE_NOTICES.replaced },
    upstream: { kind: "error", text: LIVE_NOTICES.upstream },
    slow_link: { kind: "error", text: LIVE_NOTICES.slowLink },
    revoked: { kind: "error", text: LIVE_NOTICES.notApproved },
    user: { kind: "info", text: NOTICES.ended },
  };
  for (const [reason, notice] of Object.entries(want)) {
    const s = open();
    const r = reduce(s, server({ type: "ended", reason })(s));
    assert.equal(r.state.phase, "idle", reason);
    assert.deepEqual(r.state.notice, notice, reason);
    assert.deepEqual(kinds(r.effects), [`closeTurns:${reason === "user" ? "ended" : "dropped"}`, "release", "closeSocket"], reason);
  }
});

test("a connection lost while open ends with an error and is counted as a drop", () => {
  const s = open();
  const r = reduce(s, closed(1006, 9000)(s));
  assert.equal(r.state.phase, "idle");
  assert.deepEqual(r.state.notice, { kind: "error", text: LIVE_NOTICES.dropped });
  assert.deepEqual(kinds(r.effects), ["closeTurns:dropped", "release", "dropped"]);
  assert.equal(r.effects[2].msSinceReady, 8000);
});

test("results for an ended conversation change nothing", () => {
  const s = open();
  const over = reduce(s, { type: "END", reason: "unmount" }).state;
  const idle = reduce(over, closed(1000)(over)).state;
  for (const e of [ready()(s), micReady(s), server({ type: "user_speaking" })(s), closed(1006)(s), { type: "PLAYING", conv: s.conv }]) {
    assert.equal(reduce(idle, e).state, idle, e.type);
  }
});

// ── when the standard mode takes over for good ───────────────────────────────────────

test("failures that will happen again stick for the visit; others fall back for this tap only", () => {
  for (const cause of ["unavailable", "connect", { close: 4400 }, { close: 4401 }, { close: 4408 }, { close: 4503 }, { close: 1006 }]) {
    assert.equal(afterFailure(HEALTHY, cause).broken, true, JSON.stringify(cause));
  }
  for (const cause of [{ close: 1011 }, { close: 1000 }]) {
    assert.equal(afterFailure(HEALTHY, cause), HEALTHY, JSON.stringify(cause));
  }
});

test("a slow open counts like a drop: once falls back for this tap, twice for the visit", () => {
  const once = afterFailure(HEALTHY, "timeout");
  assert.deepEqual(once, { drops: 1, broken: false });
  assert.deepEqual(afterFailure(once, "timeout"), { drops: 2, broken: true });
  assert.equal(afterDrop(once, LIVE_LIMITS.EARLY_DROP_MS + 1).broken, true, "a timeout and a drop");
});

test("two drops in a visit, or one soon after connecting, make the fallback stick", () => {
  const late = LIVE_LIMITS.EARLY_DROP_MS + 1;
  const once = afterDrop(HEALTHY, late);
  assert.deepEqual(once, { drops: 1, broken: false });
  assert.deepEqual(afterDrop(once, late), { drops: 2, broken: true });
  assert.deepEqual(afterDrop(HEALTHY, LIVE_LIMITS.EARLY_DROP_MS - 1), { drops: 1, broken: true });
  assert.equal(afterDrop({ drops: 0, broken: true }, late).broken, true, "broken stays broken");
});

test("the limits are the design's", () => {
  // Over the server's 15 s to `ready` (5 s to open Voice Live, 5 s each for its two replies).
  assert.equal(LIVE_LIMITS.CONNECT_TIMEOUT_MS, 17000);
  assert.ok(LIVE_LIMITS.CONNECT_TIMEOUT_MS > 15000);
  assert.equal(LIVE_LIMITS.PAUSE_SILENCE_MS, 1000);
  assert.equal(LIVE_LIMITS.CHUNK_MS, 100);
  assert.equal(LIVE_LIMITS.CHUNK_SAMPLES, 1600);
  assert.equal(LIVE_LIMITS.CHUNK_SAMPLES, (16000 * LIVE_LIMITS.CHUNK_MS) / 1000);
  assert.equal(LIVE_LIMITS.MAX_BUFFERED_BYTES, 65536);
  assert.equal(LIVE_LIMITS.PLAYBACK_LEAD_MS, 60);
  assert.equal(LIVE_LIMITS.EARLY_DROP_MS, 30000);
  assert.equal(LIVE_LIMITS.MAX_DROPS_PER_VISIT, 2);
});

test("limits read as words", () => {
  assert.equal(durationWords(45), "45 seconds");
  assert.equal(durationWords(60), "a minute");
  assert.equal(durationWords(120), "2 minutes");
  assert.equal(durationWords(900), "15 minutes");
});

// ── what a screen reader hears ───────────────────────────────────────────────────────

test("the screen reader is told of connecting, listening, thinking and typing, never over a voice", () => {
  assert.equal(liveView(initialLiveState()).announce, null);
  assert.equal(liveView(initialLiveState()).active, false);
  assert.equal(liveView(connecting()).announce, "starting");
  assert.equal(liveView(open()).announce, "open");
  assert.equal(liveView(open(running(true))).announce, "thinking");
  assert.equal(liveView(open({ type: "COMPOSER", hasText: true })).announce, "paused");
  assert.equal(liveView(open({ type: "PLAYING", conv: 1 })).announce, null, "the assistant is speaking");
  assert.equal(liveView(open(server({ type: "user_speaking" }))).announce, null, "the user is speaking");
  assert.equal(liveView(reduce(open(), { type: "END", reason: "user" }).state).announce, null);
  assert.equal(liveView(open()).unspoken, "", "every reply is spoken");
});
