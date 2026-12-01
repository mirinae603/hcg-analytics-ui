// The hands-free conversation's state machine (src/utils/voice/conversation.ts): every
// transition, the effects it asks for, and the rules that keep a conversation from talking
// over itself, sending noise as questions, or acting on a result that arrived too late.
// Run: npm run test:voice
import test from "node:test";
import assert from "node:assert/strict";
import {
  acceptTranscript, canStop, initialState, ownTurnRunning, phaseLabel, reduce,
  shownCaption, shownPhase, vadRunning, voiceBeingMade, NOTICES, PHRASE_NAMES, PHRASE_TEXT, VOICE_LIMITS,
} from "../../src/utils/voice/conversation.ts";
import { fallbackView, nextAnnouncement as nextShown, NO_ANNOUNCEMENT } from "../../src/utils/voice/conversationView.ts";

/** What the chat's live region says next for a state of this conversation (the view of it). */
const nextAnnouncement = (prev, s) => nextShown(prev, fallbackView(s));

// ── helpers ──────────────────────────────────────────────────────────────────────────

/** Effects as short labels, in order: "send", "chime", "vad:pause", "phrase:retry", "timer:noSpeech". */
const kinds = (effects) => effects.map((f) =>
  f.t === "vad" ? `vad:${f.op}` : f.t === "timer" ? `timer:${f.name}` : f.t === "phrase" ? `phrase:${f.name}` : f.t);

/** Run events one after another; returns the last step and every effect, in order. */
function play(state, ...events) {
  let step = { state, effects: [] };
  const all = [];
  for (const e of events) {
    step = reduce(step.state, typeof e === "function" ? e(step.state) : e);
    all.push(...step.effects);
  }
  return { ...step, all };
}

const talk = (o = {}) => ({ type: "TALK", speechOn: true, activeId: "s1", busy: false, composerHasText: false, ...o });
// Events that answer something carry the conversation (and clip or turn) they belong to;
// these read them off the current state, as the hook does when it starts the request.
const micReady = (s) => ({ type: "MIC_READY", conv: s.conv });
const phraseReady = (name) => (s) => ({ type: "PHRASE_READY", conv: s.conv, name });
const vadStart = (now = 10_000) => ({ type: "VAD_START", now });
const vadEnd = { type: "VAD_END", frames: [new Float32Array(320)] };
const heard = (text) => (s) => ({ type: "TRANSCRIBED", conv: s.conv, clip: s.clip, text });
const empty = (s) => ({ type: "EMPTY", conv: s.conv, clip: s.clip });
const sttFailed = (s) => ({ type: "TRANSCRIBE_FAILED", conv: s.conv, clip: s.clip });
const userMessage = (sid) => (s) => ({ type: "USER_MESSAGE", conv: s.conv, turn: s.turn, sid });
const speech = (o = {}) => (s) => ({ type: "SPEECH", conv: s.conv, turn: s.turn, text: "Sales were up.", token: "v1.a.b", audio: true, ...o });
const turnEnd = (outcome) => (s) => ({ type: "TURN_END", conv: s.conv, turn: s.turn, outcome });
const audioStarted = (s) => ({ type: "AUDIO_STARTED", conv: s.conv, turn: s.turn });
const audioDone = (now = 20_000) => (s) => ({ type: "AUDIO_DONE", conv: s.conv, turn: s.turn, now });
const audioFailed = (now = 20_000) => (s) => ({ type: "AUDIO_FAILED", conv: s.conv, turn: s.turn, now });
const phraseDone = (name, now = 20_000) => (s) => ({ type: "PHRASE_DONE", conv: s.conv, name, now });
const stop = (now = 40_000) => ({ type: "STOP", now });

const Q = "what were keytruda sales last month";

/** A conversation that is listening (spoken replies on unless told otherwise). */
const listening = (o = {}, ...more) => play(initialState(), talk(o), micReady, ...more).state;
/** One that has just sent Q: the chime is playing. */
const chiming = (o = {}, ...more) => play(listening(o, ...more), vadStart(), vadEnd, heard(Q)).state;
/** One that has sent Q, played the chime, and is waiting for the answer. */
const thinking = (o = {}, ...more) => play(chiming(o, ...more), phraseDone("chime")).state;
/** One whose answer is due to be spoken while the turn still runs; its voice is still being made. */
const speaking = (o = {}) => play(thinking(o), userMessage("s1"), speech()).state;
/** The same, once the reply's audio has started to play. */
const audible = (o = {}) => play(speaking(o), audioStarted).state;

/** Every non-idle phase, reached the ordinary way. */
const PHASES = {
  starting: () => play(initialState(), talk()).state,
  listening: () => listening(),
  capturing: () => play(listening(), vadStart()).state,
  transcribing: () => play(listening(), vadStart(), vadEnd).state,
  thinking: () => thinking(),
  speaking: () => speaking(),
  finishing: () => play(speaking(), audioDone()).state,
};

// ── acceptTranscript ────────────────────────────────────────────────────────────────

test("acceptTranscript keeps questions and drops noise", () => {
  for (const ok of [Q, "Top brands?", "Thank you, now show Keytruda sales", "OOF spend Bangalore"]) {
    assert.equal(acceptTranscript(ok), true, ok);
  }
  for (const bad of ["", "   ", "...", "?!", "Hello", "Thank you.", "Thanks for watching!", "you",
    "Bye.", "Okay", "OK", "hmm", "uh", "Pharmacy analytics for HCG hospitals.", "Terms: Keytruda, Opdivo."]) {
    assert.equal(acceptTranscript(bad), false, JSON.stringify(bad));
  }
  assert.equal(VOICE_LIMITS.MIN_WORDS, 2);
});

// ── starting ────────────────────────────────────────────────────────────────────────

test("the phrases are the two apologies, the same words as the server's; nothing canned is said while answering", () => {
  assert.deepEqual(PHRASE_NAMES, ["retry", "error"], "Talk fetches only these");
  assert.deepEqual(PHRASE_TEXT, {
    retry: "Sorry, I didn't catch that. Could you say it again?",
    error: "Sorry, I couldn't answer that one. Could you try asking again?",
  });
  for (const text of Object.values(PHRASE_TEXT)) {
    assert.doesNotMatch(text, /screen|checking/i, text);
    assert.doesNotMatch(text, /\d/, "no figure in a fixed phrase");
  }
});

test("Talk opens the mic, fetches the phrases and starts the 15-minute limit", () => {
  const { state, effects } = reduce(initialState(), talk());
  assert.equal(state.phase, "starting");
  assert.equal(state.conv, 1);
  assert.equal(state.boundSid, "s1");
  assert.deepEqual(kinds(effects), ["openMic", "timer:conversation", "prefetchPhrases"]);
  assert.equal(effects[1].ms, VOICE_LIMITS.MAX_CONVERSATION_MS);
  assert.equal(VOICE_LIMITS.MAX_CONVERSATION_MS, 15 * 60_000);
});

test("with spoken replies off no phrase is fetched", () => {
  const { effects } = reduce(initialState(), talk({ speechOn: false }));
  assert.deepEqual(kinds(effects), ["openMic", "timer:conversation"]);
});

test("the mic opening starts listening, a fresh detector and the quiet timer", () => {
  const { state, all } = play(initialState(), talk(), micReady);
  assert.equal(state.phase, "listening");
  assert.deepEqual(kinds(all).slice(3), ["vad:reset", "timer:noSpeech"]);
  assert.equal(all.at(-1).ms, VOICE_LIMITS.NO_SPEECH_END_MS);
});

test("a blocked mic ends at once with its message as an error", () => {
  const s = play(initialState(), talk()).state;
  const { state, effects } = reduce(s, { type: "MIC_FAILED", conv: s.conv, message: "The microphone is blocked." });
  assert.equal(state.phase, "idle");
  assert.deepEqual(state.notice, { kind: "error", text: "The microphone is blocked." });
  assert.deepEqual(kinds(effects), ["release"]);
  assert.equal(state.conv, s.conv + 1);
});

// ── listening and capturing ─────────────────────────────────────────────────────────

test("speech starts capturing; a misfire goes back to listening", () => {
  const cap = play(listening(), vadStart());
  assert.equal(cap.state.phase, "capturing");
  assert.deepEqual(cap.effects, []);
  assert.equal(reduce(cap.state, { type: "VAD_MISFIRE" }).state.phase, "listening");
});

test("a start right after the assistant spoke is its echo, and is forgotten", () => {
  const s = play(speaking(), turnEnd("done"), audioDone(50_000)).state;
  assert.equal(s.phase, "listening");
  const echo = reduce(s, vadStart(50_000 + VOICE_LIMITS.RESUME_GUARD_MS - 1));
  assert.equal(echo.state.phase, "listening");
  assert.deepEqual(kinds(echo.effects), ["vad:resume"]);
  assert.equal(reduce(s, vadStart(50_000 + VOICE_LIMITS.RESUME_GUARD_MS)).state.phase, "capturing");
});

test("listening pauses while the composer has text, and typing drops a clip being heard", () => {
  const typed = reduce(listening(), { type: "COMPOSER", hasText: true });
  assert.deepEqual(kinds(typed.effects), ["vad:pause"]);
  assert.equal(reduce(typed.state, vadStart()).state, typed.state, "no start while typing");
  const cap = play(listening(), vadStart()).state;
  const dropped = reduce(cap, { type: "COMPOSER", hasText: true });
  assert.equal(dropped.state.phase, "listening");
  assert.deepEqual(kinds(dropped.effects), ["vad:pause"]);
  assert.deepEqual(kinds(reduce(typed.state, { type: "COMPOSER", hasText: false }).effects), ["vad:resume"]);
});

test("the end of speech sends the clip to speech-to-text and pauses the detector", () => {
  const s = play(listening(), vadStart()).state;
  const { state, effects } = reduce(s, vadEnd);
  assert.equal(state.phase, "transcribing");
  assert.deepEqual(kinds(effects), ["transcribe", "vad:pause"]);
  assert.equal(effects[0].clip, state.clip);
  assert.equal(effects[0].frames, vadEnd.frames);
});

// ── transcribing ────────────────────────────────────────────────────────────────────

test("an accepted question is sent as a quick chat turn, and the quiet timer restarts", () => {
  const s = play(listening(), vadStart(), vadEnd).state;
  const { state, effects } = reduce(s, heard(` ${Q} `)(s));
  assert.equal(state.phase, "thinking");
  assert.equal(state.turn, s.turn + 1);
  assert.equal(state.ownSendStarting, true);
  assert.deepEqual(kinds(effects), ["timer:noSpeech", "send", "chime"]);
  assert.deepEqual(effects[1], { t: "send", text: Q, conv: s.conv, turn: state.turn });
});

test("an accepted question chimes at once and says nothing", () => {
  // Every phrase is decoded and ready, and still none is said.
  const s = play(listening({}, phraseReady("retry"), phraseReady("error")), vadStart(), vadEnd).state;
  const { state, effects } = reduce(s, heard(Q)(s));
  assert.deepEqual(kinds(effects), ["timer:noSpeech", "send", "chime"]);
  assert.deepEqual(effects[2], { t: "chime", conv: s.conv });
  assert.equal(state.phase, "thinking");
  assert.equal(state.voicing, "chime");
  assert.equal(state.caption, "", "the chime has no words to show");
  // Its end clears it and changes nothing else.
  const done = reduce(state, phraseDone("chime", 21_000)(state));
  assert.equal(done.state.voicing, null);
  assert.equal(done.state.phase, "thinking");
  assert.deepEqual(done.effects, []);
});

test("noise that is not a question never chimes", () => {
  const cases = [
    play(listening(), vadStart(), vadEnd, heard("Thank you.")),
    play(listening(), vadStart(), vadEnd, empty),
    play(listening(), vadStart(), vadEnd, sttFailed),
    play(listening(), vadStart(), { type: "VAD_MISFIRE" }),
  ];
  for (const r of cases) {
    assert.ok(!kinds(r.all).includes("chime"), kinds(r.all).join());
    assert.notEqual(r.state.voicing, "chime");
  }
});

test("the chime plays with spoken replies off", () => {
  const r = play(listening({ speechOn: false }), vadStart(), vadEnd, heard(Q));
  assert.deepEqual(kinds(r.effects), ["timer:noSpeech", "send", "chime"]);
  assert.equal(r.state.voicing, "chime");
});

test("a held question chimes when heard and is not chimed again when sent", () => {
  const fin = play(speaking(), audioDone()).state;
  const held = play(fin, vadStart(30_000), vadEnd, heard("and for opdivo"));
  assert.equal(held.state.pending, "and for opdivo");
  assert.equal(held.state.voicing, "chime");
  assert.deepEqual(kinds(held.effects), ["timer:noSpeech", "chime"]);
  // The last turn ends while the chime plays: the question waits for the chime.
  const ended = reduce(held.state, turnEnd("done")(held.state));
  assert.ok(!kinds(ended.effects).includes("send"));
  const sent = reduce(ended.state, phraseDone("chime")(ended.state));
  assert.deepEqual(kinds(sent.effects), ["send"]);
  assert.equal(sent.effects[0].text, "and for opdivo");
  assert.equal(sent.state.voicing, null);
  // Refused and sent again: still no second chime.
  const resent = play(sent.state, turnEnd("refused"));
  assert.deepEqual(kinds(resent.effects), ["send"]);
  assert.equal(resent.state.phase, "thinking");
  assert.equal(resent.state.voicing, null);
});

test("the chime pauses the detector and starts the echo guard", () => {
  // Asked at once: the detector is paused for the answer anyway.
  assert.equal(vadRunning(chiming()), false);
  // Held while the last turn finishes: without the chime the detector would resume at once
  // (finishing listens); with it, it stays paused until the chime ends.
  const fin = play(speaking(), audioDone()).state;
  const held = play(fin, vadStart(30_000), vadEnd, heard("and for opdivo")).state;
  assert.equal(held.phase, "finishing");
  assert.equal(vadRunning(held), false);
  assert.equal(reduce(held, vadStart(31_000)).state, held, "a start while it plays is ignored");
  const done = reduce(held, phraseDone("chime", 50_000)(held));
  assert.deepEqual(kinds(done.effects), ["vad:resume"]);
  assert.equal(done.state.quietSince, 50_000);
  // A start within the guard is the chime's own tail.
  const echo = reduce(done.state, vadStart(50_000 + VOICE_LIMITS.RESUME_GUARD_MS - 1));
  assert.equal(echo.state, done.state);
  assert.deepEqual(kinds(echo.effects), ["vad:resume"]);
  assert.equal(reduce(done.state, vadStart(50_000 + VOICE_LIMITS.RESUME_GUARD_MS)).state.phase, "capturing");
});

test("speech during the chime goes ahead, and the player queues it behind the chime", () => {
  const s = play(chiming(), userMessage("s1")).state;
  const r = reduce(s, speech()(s));
  assert.equal(r.state.phase, "speaking");
  assert.deepEqual(kinds(r.effects), ["speak"]);
  assert.equal(r.state.voicing, "chime");
  const after = play(r.state, phraseDone("chime"), audioDone(25_000));
  assert.equal(after.state.voicing, null);
  assert.equal(after.state.phase, "finishing");
});

test("noise is not asked: back to listening, a retry on the third, the end on the fourth", () => {
  let s = listening({}, phraseReady("retry"));
  const said = [];
  for (let i = 1; i <= VOICE_LIMITS.MAX_REJECTS_IN_ROW; i++) {
    const r = play(s, vadStart(100_000 * i), vadEnd, i % 2 ? heard("Thank you.") : empty);
    s = r.state;
    said.push(kinds(r.effects).filter((k) => k.startsWith("phrase")).join());
    if (i < VOICE_LIMITS.MAX_REJECTS_IN_ROW) {
      assert.equal(s.phase, "listening");
      assert.equal(s.rejects, i);
      assert.ok(!kinds(r.all).includes("send"));
      if (s.voicing) s = reduce(s, phraseDone(s.voicing)(s)).state;
    }
  }
  assert.deepEqual(said, ["", "", "phrase:retry", ""]);
  assert.equal(s.phase, "idle");
  assert.deepEqual(s.notice, { kind: "info", text: NOTICES.noise });
});

test("an accepted question resets the reject and failure counts", () => {
  const s = play(listening(), vadStart(), vadEnd, empty, vadStart(), vadEnd, sttFailed).state;
  assert.equal(s.rejects, 1);
  assert.equal(s.failures, 1);
  const asked = play(s, vadStart(), vadEnd, heard(Q)).state;
  assert.equal(asked.rejects, 0);
  assert.equal(asked.failures, 0);
});

test("a speech-to-text failure says 'didn't catch that'; two in a row end with an error", () => {
  const first = play(listening({}, phraseReady("retry")), vadStart(), vadEnd, sttFailed);
  assert.equal(first.state.phase, "listening");
  assert.deepEqual(kinds(first.effects), ["phrase:retry"]);
  assert.equal(first.state.caption, PHRASE_TEXT.retry);
  const s = reduce(first.state, phraseDone("retry")(first.state)).state;
  const second = play(s, vadStart(100_000), vadEnd, sttFailed);
  assert.equal(second.state.phase, "idle");
  assert.deepEqual(second.state.notice, { kind: "error", text: NOTICES.voiceDown });
  assert.deepEqual(kinds(second.effects), ["release"]);
});

test("with spoken replies off the retry is shown, not played", () => {
  const r = play(listening({ speechOn: false }), vadStart(), vadEnd, sttFailed);
  assert.deepEqual(kinds(r.effects), ["vad:resume"]);
  assert.equal(r.state.caption, PHRASE_TEXT.retry);
});

// ── thinking and speaking ───────────────────────────────────────────────────────────

test("the speech event shows the caption and fetches the audio", () => {
  const s = play(thinking(), userMessage("s1")).state;
  const { state, effects } = reduce(s, speech()(s));
  assert.equal(state.phase, "speaking");
  assert.equal(state.caption, "Sales were up.");
  assert.deepEqual(effects, [{ t: "speak", token: "v1.a.b", conv: s.conv, turn: s.turn }]);
});

test("a speech event without audio is a caption, and listening starts again", () => {
  for (const ev of [speech({ audio: false, token: undefined }), speech({ audio: true, token: undefined }), speech({ audio: false })]) {
    const s = play(thinking(), userMessage("s1")).state;
    const { state, effects } = reduce(s, ev(s));
    assert.equal(state.caption, "Sales were up.");
    assert.equal(state.phase, "finishing", "the turn is still running");
    assert.deepEqual(kinds(effects), ["vad:resume"]);
  }
});

test("when the audio ends: listening if the turn is done, finishing if not", () => {
  const notDone = play(speaking(), audioDone());
  assert.equal(notDone.state.phase, "finishing");
  assert.deepEqual(kinds(notDone.effects), ["vad:resume"]);
  const done = play(speaking(), turnEnd("done"), audioDone());
  assert.equal(done.state.phase, "listening");
  const failed = play(speaking(), turnEnd("done"), audioFailed());
  assert.equal(failed.state.phase, "listening");
  assert.equal(failed.state.caption, "Sales were up.", "a reply that could not play stays on screen");
});

test("the turn ending while the answer plays leaves it playing", () => {
  const r = play(speaking(), turnEnd("done"));
  assert.equal(r.state.phase, "speaking");
  assert.equal(r.state.turnDone, true);
  assert.deepEqual(r.effects, []);
});

test("a turn stopped before its answer is silent", () => {
  const r = play(thinking({}, phraseReady("error")), turnEnd("stopped"));
  assert.equal(r.state.phase, "listening");
  assert.ok(!kinds(r.effects).some((k) => k.startsWith("phrase")));
  assert.equal(r.state.caption, "");
});

test("a failed turn, or one that ended with no spoken reply, says the error phrase", () => {
  for (const outcome of ["failed", "done"]) {
    const r = play(thinking({}, phraseReady("error")), turnEnd(outcome));
    assert.equal(r.state.phase, "listening");
    assert.deepEqual(kinds(r.effects), ["phrase:error"]);
    assert.equal(r.state.voicing, "error");
    assert.equal(r.state.caption, PHRASE_TEXT.error);
    // Listening waits for the phrase to finish.
    assert.equal(vadRunning(r.state), false);
    assert.deepEqual(kinds(reduce(r.state, phraseDone("error")(r.state)).effects), ["vad:resume"]);
  }
  const off = play(thinking({ speechOn: false }), turnEnd("failed"));
  assert.equal(off.state.caption, PHRASE_TEXT.error, "shown when it cannot be spoken");
  assert.deepEqual(kinds(off.effects), ["vad:resume"]);
});

test("a refused question is held and tried again; a second refusal ends", () => {
  const busyNow = play(thinking(), { type: "BUSY", busy: true }, turnEnd("refused"));
  assert.equal(busyNow.state.phase, "listening");
  assert.equal(busyNow.state.pending, Q);
  assert.ok(!kinds(busyNow.effects).includes("send"), "held while the chat is busy");
  const retried = reduce(busyNow.state, { type: "BUSY", busy: false });
  assert.deepEqual(kinds(retried.effects), ["send", "vad:pause"]);
  assert.equal(retried.effects[0].text, Q);
  assert.equal(retried.state.phase, "thinking");
  const again = reduce(retried.state, turnEnd("refused")(retried.state));
  assert.equal(again.state.phase, "idle");
  assert.deepEqual(again.state.notice, { kind: "error", text: NOTICES.noChat });
});

// ── finishing: the next question while the last one ends ─────────────────────────────

test("a question heard while the last turn finishes is held, shown, and sent when it ends", () => {
  const fin = play(speaking(), audioDone()).state;
  assert.equal(fin.phase, "finishing");
  const held = play(fin, vadStart(30_000), vadEnd, heard("and for opdivo"), phraseDone("chime", 31_000));
  assert.equal(held.state.phase, "finishing");
  assert.equal(held.state.pending, "and for opdivo");
  assert.ok(!kinds(held.all).includes("send"));
  const sent = reduce(held.state, turnEnd("done")(held.state));
  assert.equal(sent.state.phase, "thinking");
  assert.equal(sent.state.pending, null);
  assert.deepEqual(kinds(sent.effects), ["send", "vad:pause"]);
  assert.equal(sent.effects[0].text, "and for opdivo");
});

test("a question heard while a typed one is answering waits for the chat to be free", () => {
  const s = listening({}, { type: "BUSY", busy: true });
  const held = play(s, vadStart(), vadEnd, heard(Q), phraseDone("chime"));
  assert.equal(held.state.phase, "listening");
  assert.equal(held.state.pending, Q);
  const sent = reduce(held.state, { type: "BUSY", busy: false });
  assert.equal(sent.state.phase, "thinking");
  assert.equal(sent.effects[0].text, Q);
});

// ── Stop ────────────────────────────────────────────────────────────────────────────

test("Stop in each phase stops only that step", () => {
  const cap = reduce(PHASES.capturing(), stop());
  assert.equal(cap.state.phase, "listening");
  assert.deepEqual(kinds(cap.effects), ["vad:resume"]);

  const tr0 = PHASES.transcribing();
  const tr = reduce(tr0, stop());
  assert.equal(tr.state.phase, "listening");
  assert.deepEqual(kinds(tr.effects), ["abortTranscribe", "vad:resume"]);
  assert.equal(reduce(tr.state, heard(Q)(tr0)).state, tr.state, "the abandoned clip's text is dropped");

  const th = reduce(PHASES.thinking(), stop());
  assert.equal(th.state.phase, "finishing", "the stopped turn still has to end");
  assert.deepEqual(kinds(th.effects), ["stopAudio", "stopChat", "vad:resume"]);
  const after = reduce(th.state, turnEnd("stopped")(th.state));
  assert.equal(after.state.phase, "listening");
  assert.ok(!kinds(after.effects).some((k) => k.startsWith("phrase")), "no error phrase after Stop");

  const sp = reduce(PHASES.speaking(), stop());
  assert.equal(sp.state.phase, "finishing");
  assert.deepEqual(kinds(sp.effects), ["stopAudio", "vad:resume"]);
  assert.equal(reduce(sp.state, audioDone()(sp.state)).state, sp.state, "late audio is not acted on");

  const ls = PHASES.listening();
  assert.equal(reduce(ls, stop()).state, ls);
});

test("Stop during the chime silences it, and listening waits for it to end", () => {
  const s = chiming();
  assert.equal(s.voicing, "chime");
  const r = reduce(s, stop());
  assert.deepEqual(kinds(r.effects), ["stopAudio", "stopChat"]);
  assert.equal(r.state.phase, "finishing");
  assert.equal(vadRunning(r.state), false, "the stopped chime reports its end first");
  assert.deepEqual(kinds(reduce(r.state, phraseDone("chime", 40_100)(r.state)).effects), ["vad:resume"]);
});

test("Stop that cuts the answer off starts the echo guard: its tail is not heard as the user", () => {
  const cut = reduce(speaking(), stop(40_000)).state;
  assert.equal(cut.quietSince, 40_000);
  assert.equal(cut.phase, "finishing");
  const echo = reduce(cut, vadStart(40_000 + VOICE_LIMITS.RESUME_GUARD_MS - 1));
  assert.equal(echo.state, cut, "still the assistant's own sound");
  assert.deepEqual(kinds(echo.effects), ["vad:resume"]);
  assert.equal(reduce(cut, vadStart(40_000 + VOICE_LIMITS.RESUME_GUARD_MS)).state.phase, "capturing");
});

test("Stop that cuts a phrase or the chime off starts the echo guard too", () => {
  const chimed = chiming();
  assert.equal(chimed.voicing, "chime");
  assert.equal(reduce(chimed, stop(41_000)).state.quietSince, 41_000, "the chime");

  // Three clips that were not a question: the retry phrase plays while it listens.
  const retrying = play(listening({}, phraseReady("retry")),
    vadStart(), vadEnd, empty, vadStart(11_000), vadEnd, empty, vadStart(12_000), vadEnd, empty).state;
  assert.equal(retrying.voicing, "retry");
  assert.equal(reduce(retrying, stop(42_000)).state.quietSince, 42_000, "the retry phrase");
});

test("Stop with nothing playing leaves the echo guard where it was", () => {
  for (const name of ["capturing", "transcribing", "thinking"]) {
    const s = PHASES[name]();
    assert.equal(s.voicing, null, name);
    assert.equal(reduce(s, stop(43_000)).state.quietSince, s.quietSince, name);
  }
});

// ── the status line ─────────────────────────────────────────────────────────────────

test("the status line names each phase, says when typing pauses it, and is empty when idle", () => {
  assert.equal(phaseLabel(initialState()), "");
  const want = {
    starting: "Starting the microphone…",
    listening: "Listening…",
    capturing: "Hearing you",
    transcribing: "Turning it into text",
    thinking: "Thinking…",
    speaking: "Thinking…", // its voice is still being made: see "the voice being made" below
    finishing: "Finishing up — you can ask the next one",
  };
  for (const [name, make] of Object.entries(PHASES)) assert.equal(phaseLabel(make()), want[name], name);
  assert.equal(phaseLabel(audible()), "Speaking");
  const typing = { type: "COMPOSER", hasText: true };
  assert.equal(phaseLabel(reduce(PHASES.listening(), typing).state), "Paused while you type");
  assert.equal(phaseLabel(reduce(PHASES.finishing(), typing).state), "Paused while you type");
  assert.equal(phaseLabel(reduce(PHASES.thinking(), typing).state), "Thinking…", "only listening pauses");
  assert.equal(phaseLabel(chiming()), "Thinking…", "while the chime plays too");
});

test("Stop is offered while a question is heard or answered, or a phrase plays, never for the chime alone", () => {
  assert.equal(canStop(initialState()), false);
  for (const name of ["starting", "listening"]) assert.equal(canStop(PHASES[name]()), false, name);
  for (const name of ["capturing", "transcribing", "thinking", "speaking", "finishing"]) {
    assert.equal(canStop(PHASES[name]()), true, name);
  }
  assert.equal(canStop(chiming()), true, "thinking, with the chime playing");
  // A question held while a typed one answers: listening, with only the chime playing.
  const held = play(listening({}, { type: "BUSY", busy: true }), vadStart(), vadEnd, heard(Q)).state;
  assert.equal(held.phase, "listening");
  assert.equal(held.voicing, "chime");
  assert.equal(canStop(held), false);
  // The retry phrase playing while it listens can be stopped.
  const retrying = play(listening({}, phraseReady("retry")), vadStart(), vadEnd, sttFailed).state;
  assert.equal(retrying.phase, "listening");
  assert.equal(retrying.voicing, "retry");
  assert.equal(canStop(retrying), true);
});

/** Run events from `state` as the chat's live region sees them: the text it holds after
 *  each, and how many times that text changed (each change is read out). */
function announce(state, ...events) {
  let a = nextAnnouncement(NO_ANNOUNCEMENT, state);
  let s = state;
  const said = [a.text];
  for (const e of events) {
    s = reduce(s, typeof e === "function" ? e(s) : e).state;
    const next = nextAnnouncement(a, s);
    if (next !== a) said.push(next.text);
    a = next;
  }
  return { said, state: s, last: a };
}

test("a screen reader hears each kind of moment once: a reply with spoken replies off", () => {
  const { said, state } = announce(listening({ speechOn: false }),
    vadStart(), vadEnd, heard(Q), userMessage("s1"), speech({ audio: false, token: "" }), turnEnd("done"));
  assert.equal(state.phase, "listening");
  assert.equal(state.caption, "Sales were up.", "the reply has its own region; the status never carries it");
  assert.deepEqual(said, ["Listening…", "Thinking…", "Finishing up — you can ask the next one"],
    "nothing while the user speaks, and the turn ending does not say it again");
});

test("a noise that was not a question, or the next question being heard, says nothing new", () => {
  // Hearing and transcribing are never announced: the reader would talk into the open mic.
  const misfires = announce(listening(), vadStart(), { type: "VAD_MISFIRE" }, vadStart(12_000), { type: "VAD_MISFIRE" });
  assert.equal(misfires.state.phase, "listening");
  assert.deepEqual(misfires.said, ["Listening…"]);

  const next = announce(play(speaking(), audioDone()).state, vadStart(30_000), vadEnd, empty);
  assert.deepEqual(next.said, ["Finishing up — you can ask the next one"]);
});

test("spoken replies are not announced over, and typing and starting are", () => {
  const spoken = announce(thinking(), userMessage("s1"), speech(), audioDone(), turnEnd("done"));
  assert.deepEqual(spoken.said, ["Thinking…", "Finishing up — you can ask the next one"], "the user hears the reply itself");

  const typing = announce(listening(), { type: "COMPOSER", hasText: true }, { type: "COMPOSER", hasText: false });
  assert.deepEqual(typing.said, ["Listening…", "Paused while you type", "Listening…"]);

  assert.equal(nextAnnouncement(NO_ANNOUNCEMENT, PHASES.starting()).text, "Starting the microphone…");
  assert.equal(nextAnnouncement(NO_ANNOUNCEMENT, initialState()), NO_ANNOUNCEMENT, "idle says nothing");
});

test("an unchanged announcement is the same object, so the live region is left alone", () => {
  const first = nextAnnouncement(NO_ANNOUNCEMENT, listening());
  assert.equal(nextAnnouncement(first, listening()), first);
  assert.equal(nextAnnouncement(first, PHASES.capturing()), first);
  assert.equal(nextAnnouncement(first, PHASES.transcribing()), first);
  assert.equal(nextAnnouncement(first, PHASES.finishing()), first);
});

// ── the voice being made ────────────────────────────────────────────────────────────

test("the bar says Thinking… until the reply can be heard, then Speaking", () => {
  const s = speaking();
  assert.equal(s.phase, "speaking");
  assert.equal(voiceBeingMade(s), true);
  assert.equal(shownPhase(s), "thinking");
  assert.equal(phaseLabel(s), "Thinking…");
  const heardNow = reduce(s, audioStarted(s));
  assert.deepEqual(heardNow.effects, [], "only the words on screen change");
  assert.equal(heardNow.state.audioStarted, true);
  assert.equal(voiceBeingMade(heardNow.state), false);
  assert.equal(shownPhase(heardNow.state), "speaking");
  assert.equal(phaseLabel(heardNow.state), "Speaking");
});

test("the reply's words show as its voice starts, not under Thinking…", () => {
  const s = speaking();
  assert.equal(s.caption, "Sales were up.", "kept, for when it plays or cannot");
  assert.equal(shownCaption(s), "");
  assert.equal(shownCaption(audible()), "Sales were up.");
  // A reply that could not play is still shown.
  assert.equal(shownCaption(play(speaking(), audioFailed()).state), "Sales were up.");
});

test("with spoken replies off the caption shows at once and nothing waits for a voice", () => {
  const s = play(thinking({ speechOn: false }), userMessage("s1"), speech({ audio: false, token: undefined })).state;
  assert.equal(voiceBeingMade(s), false);
  assert.equal(shownCaption(s), "Sales were up.");
  assert.equal(phaseLabel(s), "Finishing up — you can ask the next one");
});

test("a reply that starts late, twice, or for another turn or conversation changes nothing", () => {
  const s = speaking();
  assert.equal(reduce(s, { ...audioStarted(s), turn: s.turn - 1 }).state, s, "an earlier turn");
  assert.equal(reduce(s, { ...audioStarted(s), conv: s.conv - 1 }).state, s, "an ended conversation");
  const on = audible();
  assert.equal(reduce(on, audioStarted(on)).state, on, "already playing");
  const stopped = reduce(s, stop()).state;
  assert.equal(reduce(stopped, audioStarted(s)).state, stopped, "stopped while it was being made");
  const done = play(speaking(), audioDone()).state;
  assert.equal(reduce(done, audioStarted(done)).state, done, "already over");
  const t = thinking();
  assert.equal(reduce(t, audioStarted(t)).state, t, "no reply yet");
});

test("each new question waits for its own voice", () => {
  const next = play(audible(), turnEnd("done"), audioDone(), vadStart(30_000), vadEnd, heard("and for opdivo"),
    phraseDone("chime", 31_000), userMessage("s1"), speech()).state;
  assert.equal(next.phase, "speaking");
  assert.equal(next.audioStarted, false);
  assert.equal(phaseLabel(next), "Thinking…");
});

test("Stop is offered while the voice is being made, and cuts it off", () => {
  const s = speaking();
  assert.equal(canStop(s), true);
  const r = reduce(s, stop(41_000));
  assert.ok(kinds(r.effects).includes("stopAudio"));
  assert.equal(r.state.phase, "finishing");
});

test("the wait for the voice is not announced again: it is still thinking", () => {
  const spoken = announce(thinking(), userMessage("s1"), speech(), audioStarted, audioDone(), turnEnd("done"));
  assert.deepEqual(spoken.said, ["Thinking…", "Finishing up — you can ask the next one"]);
});

// ── whose turn the thinking belongs to ──────────────────────────────────────────────

test("the conversation's own question runs from its send until its turn ends", () => {
  assert.equal(ownTurnRunning(initialState()), false);
  assert.equal(ownTurnRunning(listening()), false);
  assert.equal(ownTurnRunning(chiming()), true, "sent, with the chime playing");
  assert.equal(ownTurnRunning(thinking()), true);
  assert.equal(ownTurnRunning(speaking()), true);
  assert.equal(ownTurnRunning(play(speaking(), audioDone()).state), true, "finishing: the answer is still written");
  assert.equal(ownTurnRunning(play(speaking(), turnEnd("done")).state), false, "the chat is done; the voice plays on");
  assert.equal(ownTurnRunning(play(thinking(), turnEnd("failed")).state), false);
});

test("a typed question answered during a conversation is not the conversation's", () => {
  // The user typed while it listened: the chat is busy with their question, not ours, and a
  // spoken question heard meanwhile waits for it.
  const typed = listening({}, { type: "BUSY", busy: true });
  assert.equal(ownTurnRunning(typed), false);
  const held = play(typed, vadStart(), vadEnd, heard(Q)).state;
  assert.equal(held.pending, Q);
  assert.equal(ownTurnRunning(held), false, "held, not yet asked");
});

// ── ending ──────────────────────────────────────────────────────────────────────────

test("End from every phase releases everything", () => {
  for (const [name, make] of Object.entries(PHASES)) {
    const s = make();
    assert.equal(s.phase, name);
    const r = reduce(s, { type: "END", reason: "user" });
    assert.equal(r.state.phase, "idle", name);
    assert.deepEqual(kinds(r.effects), ["release"], name);
    assert.deepEqual(r.state.notice, { kind: "info", text: NOTICES.ended });
    assert.equal(r.state.conv, s.conv + 1);
    assert.equal(r.state.turn, s.turn, "turn numbers never repeat");
  }
  const gone = reduce(listening(), { type: "END", reason: "track" });
  assert.deepEqual(gone.state.notice, { kind: "error", text: NOTICES.micGone });
});

test("End when idle does nothing", () => {
  const s = initialState();
  assert.equal(reduce(s, { type: "END", reason: "user" }).state, s);
});

test("late results from an ended conversation are dropped", () => {
  const s = speaking();
  const ended = reduce(s, { type: "END", reason: "user" }).state;
  for (const ev of [speech()(s), audioDone()(s), turnEnd("done")(s), heard(Q)(s), micReady(s), phraseReady("retry")(s), phraseDone("chime")(s)]) {
    assert.equal(reduce(ended, ev).state, ended, ev.type);
  }
  // Nor do they reach a new conversation started since.
  const next = reduce(ended, talk()).state;
  assert.equal(reduce(next, micReady(s)).state, next);
  assert.equal(reduce(next, speech()(s)).state, next);
});

test("results for an earlier turn are dropped", () => {
  const s = speaking();
  const old = { ...turnEnd("done")(s), turn: s.turn - 1 };
  assert.equal(reduce(s, old).state, s);
  assert.equal(reduce(s, { ...audioDone()(s), turn: s.turn - 1 }).state, s);
});

test("the 15-minute limit ends from any phase", () => {
  for (const [name, make] of Object.entries(PHASES)) {
    const s = make();
    const r = reduce(s, { type: "CONVERSATION_TIMEOUT", conv: s.conv });
    assert.equal(r.state.phase, "idle", name);
    assert.deepEqual(r.state.notice, { kind: "info", text: NOTICES.tooLong });
  }
});

test("two quiet minutes end a listening conversation, but not one mid-answer", () => {
  const ls = listening();
  const quiet = reduce(ls, { type: "NO_SPEECH_TIMEOUT", conv: ls.conv });
  assert.equal(quiet.state.phase, "idle");
  assert.deepEqual(quiet.state.notice, { kind: "info", text: NOTICES.quiet });

  const th = thinking();
  const busy = reduce(th, { type: "NO_SPEECH_TIMEOUT", conv: th.conv });
  assert.equal(busy.state.phase, "thinking");
  assert.deepEqual(kinds(busy.effects), ["timer:noSpeech"]);

  // Running out while a sound is being heard: it ends if that sound was not a question.
  const cap = play(listening(), vadStart()).state;
  const expired = reduce(cap, { type: "NO_SPEECH_TIMEOUT", conv: cap.conv }).state;
  assert.equal(expired.phase, "capturing");
  assert.equal(reduce(expired, { type: "VAD_MISFIRE" }).state.phase, "idle");
  const asked = play(expired, vadEnd, heard(Q)).state;
  assert.equal(asked.phase, "thinking", "a real question carries on");
  assert.equal(asked.quietExpired, false);
});

test("quiet while the browser had paused the audio ends with a note that says so", () => {
  // Nothing reached the detector, so "two minutes of quiet" would be wrong.
  const ls = listening();
  const paused = reduce(ls, { type: "NO_SPEECH_TIMEOUT", conv: ls.conv, audioPaused: true });
  assert.equal(paused.state.phase, "idle");
  assert.deepEqual(paused.state.notice, { kind: "info", text: NOTICES.audioPaused });
  assert.ok(kinds(paused.effects).includes("release"));

  // A clip being heard when the audio paused can never end by itself, so it ends too.
  const cap = play(listening(), vadStart()).state;
  const stuck = reduce(cap, { type: "NO_SPEECH_TIMEOUT", conv: cap.conv, audioPaused: true });
  assert.equal(stuck.state.phase, "idle");
  assert.deepEqual(stuck.state.notice, { kind: "info", text: NOTICES.audioPaused });

  // Mid-answer it is the same as plain quiet: the two minutes start again.
  const th = thinking();
  const busy = reduce(th, { type: "NO_SPEECH_TIMEOUT", conv: th.conv, audioPaused: true });
  assert.equal(busy.state.phase, "thinking");
  assert.deepEqual(kinds(busy.effects), ["timer:noSpeech"]);
});

test("only an accepted question restarts the quiet timer", () => {
  const noise = play(listening(), vadStart(), vadEnd, heard("Thank you."));
  assert.ok(!kinds(noise.all).includes("timer:noSpeech"));
  const real = play(listening(), vadStart(), vadEnd, heard(Q));
  assert.ok(kinds(real.all).includes("timer:noSpeech"));
});

// ── the chat session ────────────────────────────────────────────────────────────────

test("the first question in a new chat keeps the conversation going", () => {
  // No chat open: the conversation starts unbound, and send() creates one.
  const s = thinking({ activeId: "" });
  assert.equal(s.ownSendStarting, true);
  const created = reduce(s, { type: "ACTIVE_ID", id: "new" });
  assert.equal(created.state, s, "our own send switching the chat is ignored");
  const bound = reduce(s, userMessage("new")(s)).state;
  assert.equal(bound.boundSid, "new");
  assert.equal(bound.ownSendStarting, false);
  assert.equal(reduce(bound, { type: "ACTIVE_ID", id: "new" }).state, bound);
  // Asking from an open chat that send() replaces with a new one works the same way.
  const t = thinking({ activeId: "old" });
  const moved = play(t, { type: "ACTIVE_ID", id: "fresh" }, userMessage("fresh"));
  assert.equal(moved.state.phase, "thinking");
  assert.equal(moved.state.boundSid, "fresh");
});

test("the user opening another chat ends the conversation", () => {
  const s = play(thinking(), userMessage("s1"), speech()).state;
  const r = reduce(s, { type: "ACTIVE_ID", id: "s2" });
  assert.equal(r.state.phase, "idle");
  assert.deepEqual(kinds(r.effects), ["release"]);
  // While listening, too.
  assert.equal(reduce(listening(), { type: "ACTIVE_ID", id: "s2" }).state.phase, "idle");
  // A conversation started with no chat open takes the first one that opens.
  const unbound = listening({ activeId: "" });
  const took = reduce(unbound, { type: "ACTIVE_ID", id: "s9" }).state;
  assert.equal(took.phase, "listening");
  assert.equal(took.boundSid, "s9");
});

// ── invariants ──────────────────────────────────────────────────────────────────────

test("events a phase does not handle return the same state and no effects", () => {
  const cases = [
    [PHASES.listening, vadEnd],
    [PHASES.listening, { type: "VAD_MISFIRE" }],
    [PHASES.listening, talk()],
    [PHASES.capturing, vadStart()],
    [PHASES.thinking, vadStart()],
    [PHASES.thinking, audioDone()],
    [PHASES.speaking, speech()],
    [PHASES.starting, stop()],
    [PHASES.starting, vadStart()],
    [() => initialState(), speech()],
    [() => initialState(), stop()],
  ];
  for (const [make, ev] of cases) {
    const s = make();
    const e = typeof ev === "function" ? ev(s) : ev;
    const r = reduce(s, e);
    assert.equal(r.state, s, `${s.phase} + ${e.type}`);
    assert.deepEqual(r.effects, [], `${s.phase} + ${e.type}`);
  }
});

test("the detector runs exactly in listening, capturing and finishing, never over the assistant", () => {
  // Follow a whole conversation, applying each vad effect to a pretend detector, and check
  // after every step that it runs exactly when the state says it should.
  let running = false;
  let s = initialState();
  const script = [
    talk(), phraseReady("retry"), phraseReady("error"), micReady,
    vadStart(), vadEnd, heard(Q),          // asked, chimed
    phraseDone("chime"), userMessage("s1"), speech(),
    audioDone(),                           // finishing
    vadStart(30_000), vadEnd, heard("and for opdivo"), // held, chimed
    phraseDone("chime", 31_000),
    turnEnd("done"),                       // the held question goes
    turnEnd("failed"),                     // error phrase
    phraseDone("error"), { type: "COMPOSER", hasText: true }, { type: "COMPOSER", hasText: false },
    vadStart(60_000), stop(),
    { type: "END", reason: "user" },
  ];
  for (const ev of script) {
    const r = reduce(s, typeof ev === "function" ? ev(s) : ev);
    for (const fx of r.effects) if (fx.t === "vad") running = fx.op !== "pause";
    s = r.state;
    if (s.phase !== "idle") assert.equal(running, vadRunning(s), `after ${ev.type ?? "event"} in ${s.phase}`);
    if (s.phase === "speaking" || s.phase === "thinking" || s.phase === "transcribing" || s.voicing) {
      assert.equal(vadRunning(s), false, `${s.phase} with ${s.voicing}`);
    }
  }
  assert.equal(s.phase, "idle");
});
