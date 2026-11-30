// The hands-free conversation in the AI chat, as a state machine. The user taps Talk; the
// browser listens, notices a question (vad.ts), turns it into text (POST /ai/transcribe),
// asks it as an ordinary chat turn, plays a soft chime the moment a question is accepted,
// speaks the server's summary of the answer (the turn's `speech` event, audio from
// POST /ai/speak), and listens again. Half-duplex: it never listens while the assistant
// speaks or the chime plays, so it does not hear itself.
//
// reduce(state, event) returns the next state and the EFFECTS to run (open the mic, send,
// play...), which useVoiceConversation carries out. Nothing here touches the browser, so
// every rule is tested under Node (tests/voice/conversation.test.mjs).
//
// Late results are dropped, not acted on: every async result carries the conversation
// (`conv`) it belongs to, and the transcription (`clip`) or chat turn (`turn`) it answers.
// A transcript arriving after End, or audio after Stop, changes nothing.

export type Phase =
  | "idle" | "starting" | "listening" | "capturing" | "transcribing" | "thinking" | "speaking" | "finishing";

/** The server's fixed phrases (GET /ai/speak/phrases/{name}, voice_reply.PHRASES). Both
 *  are apologies: nothing canned is said while a question is being answered. */
export type PhraseName = "retry" | "error";

/** What can play besides a reply: a phrase, or the chime made in the browser (chime.ts). */
export type Sound = PhraseName | "chime";

/** How a chat turn ended (AiChatContext SendOptions.onEnd). */
export type TurnOutcome = "done" | "stopped" | "failed" | "refused";

export type Notice = { kind: "info" | "error"; text: string } | null;

export type EndReason = "user" | "hidden" | "unmount" | "session" | "track";

/** What the phrases say, to show as the caption when they cannot be played. The same
 *  words as the server's voice_reply.PHRASES; "error" is speech.ERROR. */
export const PHRASE_TEXT: Record<PhraseName, string> = {
  retry: "Sorry, I didn't catch that. Could you say it again?",
  error: "Sorry, I couldn't answer that one. Could you try asking again?",
};

/** The phrases a conversation fetches when it starts, so each can play at once. */
export const PHRASE_NAMES = Object.keys(PHRASE_TEXT) as PhraseName[];

export const VOICE_LIMITS = {
  /** Two minutes without an accepted question ends the conversation. */
  NO_SPEECH_END_MS: 120_000,
  /** No conversation runs longer than this; a tap on Talk carries on. */
  MAX_CONVERSATION_MS: 900_000,
  TRANSCRIBE_TIMEOUT_MS: 20_000,
  /** The server gives text-to-speech 8 s, one retry included. */
  SPEAK_TIMEOUT_MS: 12_000,
  /** A start this soon after the assistant stops is its own echo, not the user. */
  RESUME_GUARD_MS: 300,
  /** Sounds that were not a question, in a row, before the conversation gives up. */
  MAX_REJECTS_IN_ROW: 4,
  /** Speech-to-text failures in a row before it gives up. */
  MAX_FAILURES_IN_ROW: 2,
  /** A question has at least this many words. */
  MIN_WORDS: 2,
  /** The browser's auto-gain off: it raises the level in silence, which an energy detector
   *  reads as the room getting louder. Field tests may show a device that needs it. */
  AGC: false,
};

/** Things speech-to-text "hears" in noise or silence. Only a transcript that is wholly one
 *  of these is dropped; "thank you, now show Keytruda sales" is a question. */
const NOISE_PHRASES = new Set(["thank you", "thanks", "thanks for watching", "you", "bye", "okay", "ok", "hmm", "uh"]);

/** The speech-to-text hint the server sends with each clip (transcribe.hint_from:
 *  "Pharmacy analytics for HCG hospitals. Terms: ..."). On a clip with no words the model
 *  sometimes reads it back, which must never be asked as a question. */
const HINT_ECHOES = ["pharmacy analytics for hcg", "terms:"];

/** Whether a transcript is a question worth asking, rather than noise. Every accepted one is
 *  a real chat turn, saved in the shared history, so the bar is "clearly words". */
export function acceptTranscript(text: string): boolean {
  const lower = (text || "").trim().toLowerCase();
  if (!lower) return false;
  if (HINT_ECHOES.some((h) => lower.includes(h))) return false;
  const words = lower.replace(/[^a-z0-9\s']/g, " ").split(/\s+/).filter((w) => /[a-z0-9]/.test(w));
  if (!words.length) return false;
  if (NOISE_PHRASES.has(words.join(" "))) return false;
  return words.length >= VOICE_LIMITS.MIN_WORDS;
}

export type ConvState = {
  phase: Phase;
  /** Bumped when a conversation starts and when it ends. */
  conv: number;
  /** Bumped for each question sent. */
  turn: number;
  /** Bumped for each clip sent to speech-to-text, and when one is abandoned. */
  clip: number;
  /** What the assistant said (or would have said, with spoken replies off). */
  caption: string;
  notice: Notice;
  /** No question of ours is in flight (initially true). */
  turnDone: boolean;
  /** The current answer's audio has finished or was skipped. */
  audioDone: boolean;
  /** The current answer's audio has started playing. Until it does, the voice is still
   *  being made (a second or more), and the bar still says "Thinking…" (shownPhase). */
  audioStarted: boolean;
  /** A question heard while the last one was still finishing; sent when it ends. */
  pending: string | null;
  rejects: number;
  failures: number;
  /** Times in a row the chat refused our question. */
  refusals: number;
  /** The chat session this conversation belongs to. */
  boundSid: string;
  /** Our send has started but its question is not saved yet: the chat may be creating a
   *  session for it, and the switch to that session must not end the conversation. */
  ownSendStarting: boolean;
  /** The question in flight, held again if the chat refuses it. */
  asked: string;
  /** Spoken replies are set up on the server (/ai/status speech). */
  speechOn: boolean;
  /** Which phrases are fetched and decoded, so can play at once. */
  ready: Record<PhraseName, boolean>;
  /** A phrase or the chime is playing; listening waits for it. */
  voicing: Sound | null;
  /** When the assistant last stopped talking (performance.now() ms). */
  quietSince: number;
  /** The two quiet minutes ran out while a clip was being heard; if it was not a question,
   *  the conversation ends. */
  quietExpired: boolean;
  /** Mirrors of the chat's state. */
  busy: boolean;
  composerHasText: boolean;
};

export type Effect =
  | { t: "openMic"; conv: number }
  | { t: "prefetchPhrases"; conv: number }
  | { t: "timer"; name: "conversation" | "noSpeech"; ms: number; conv: number }
  | { t: "vad"; op: "reset" | "pause" | "resume" }
  | { t: "transcribe"; frames: Float32Array[]; conv: number; clip: number }
  | { t: "abortTranscribe" }
  | { t: "send"; text: string; conv: number; turn: number }
  | { t: "stopChat" }
  | { t: "phrase"; name: PhraseName; conv: number }
  | { t: "chime"; conv: number }
  | { t: "speak"; token: string; conv: number; turn: number }
  | { t: "stopAudio" }
  | { t: "release" };

export type ConvEvent =
  | { type: "TALK"; speechOn: boolean; activeId: string; busy: boolean; composerHasText: boolean }
  | { type: "MIC_READY"; conv: number }
  | { type: "MIC_FAILED"; conv: number; message: string }
  | { type: "PHRASE_READY"; conv: number; name: PhraseName }
  | { type: "VAD_START"; now: number }
  | { type: "VAD_MISFIRE" }
  | { type: "VAD_END"; frames: Float32Array[] }
  | { type: "TRANSCRIBED"; conv: number; clip: number; text: string }
  | { type: "EMPTY"; conv: number; clip: number }
  | { type: "TRANSCRIBE_FAILED"; conv: number; clip: number }
  | { type: "USER_MESSAGE"; conv: number; turn: number; sid: string }
  | { type: "SPEECH"; conv: number; turn: number; text: string; token?: string; audio: boolean }
  | { type: "TURN_END"; conv: number; turn: number; outcome: TurnOutcome }
  /** The reply's audio has actually started to play (behind the chime, if that was on). */
  | { type: "AUDIO_STARTED"; conv: number; turn: number }
  | { type: "AUDIO_DONE"; conv: number; turn: number; now: number }
  | { type: "AUDIO_FAILED"; conv: number; turn: number; now: number }
  | { type: "PHRASE_DONE"; conv: number; name: Sound; now: number }
  /** `audioPaused`: the browser had paused the conversation's audio, so no sound reached
   *  the detector and the quiet was the microphone's, not the user's. */
  | { type: "NO_SPEECH_TIMEOUT"; conv: number; audioPaused?: boolean }
  | { type: "CONVERSATION_TIMEOUT"; conv: number }
  /** `now`: when the user tapped Stop (performance.now() ms); audio it cuts off is still
   *  leaving the speakers for a moment after. */
  | { type: "STOP"; now: number }
  | { type: "END"; reason: EndReason }
  | { type: "ACTIVE_ID"; id: string }
  | { type: "BUSY"; busy: boolean }
  | { type: "COMPOSER"; hasText: boolean };

export type Step = { state: ConvState; effects: Effect[] };

const NO_PHRASES: Record<PhraseName, boolean> = { retry: false, error: false };

export const NOTICES = {
  quiet: "Conversation ended after two minutes of quiet.",
  audioPaused: "Conversation ended — the browser paused the sound. Tap Talk to start again.",
  tooLong: "Conversation ended after 15 minutes. Tap Talk to carry on.",
  noise: "Conversation ended — it kept hearing sounds that weren't a question.",
  voiceDown: "Voice isn't working right now. Please type your question.",
  noChat: "Couldn't start a new chat. Please try again.",
  ended: "Conversation ended.",
  micGone: "The microphone was disconnected.",
};

export function initialState(): ConvState {
  return {
    phase: "idle", conv: 0, turn: 0, clip: 0,
    caption: "", notice: null,
    turnDone: true, audioDone: true, audioStarted: false, pending: null,
    rejects: 0, failures: 0, refusals: 0,
    boundSid: "", ownSendStarting: false, asked: "",
    speechOn: false, ready: NO_PHRASES, voicing: null,
    quietSince: 0, quietExpired: false,
    busy: false, composerHasText: false,
  };
}

/** What the conversation is doing, in words: the bar's status line, and what a screen reader
 *  hears when it moves to a new kind of moment (nextAnnouncement). */
const PHASE_LABELS: Record<Exclude<Phase, "idle">, string> = {
  starting: "Starting the microphone…",
  listening: "Listening…",
  capturing: "Hearing you",
  transcribing: "Turning it into text",
  thinking: "Thinking…",
  speaking: "Speaking",
  finishing: "Finishing up — you can ask the next one",
};

/** The reply is due to be spoken but its voice is still being made: no sound yet. */
export function voiceBeingMade(s: ConvState): boolean {
  return s.phase === "speaking" && !s.audioStarted;
}

/** The phase as the user sees and hears it: speaking only once the reply can be heard.
 *  Until then the assistant is still, as far as anyone can tell, thinking. */
export function shownPhase(s: ConvState): Phase {
  return voiceBeingMade(s) ? "thinking" : s.phase;
}

/** The reply's words for the bar, shown once its voice starts, so they never sit under
 *  "Thinking…"; shown at once when the reply is not spoken. */
export function shownCaption(s: ConvState): string {
  return voiceBeingMade(s) ? "" : s.caption;
}

/** The conversation's own question is being answered: from the moment it is sent until
 *  its chat turn ends. The bar then shows the progress ("Thinking…"), and the chat leaves
 *  its own thinking line out, so there is one, not two. */
export function ownTurnRunning(s: ConvState): boolean {
  return s.phase !== "idle" && !s.turnDone;
}

/** Listening is paused while the user types (vadRunning). */
export function pausedForTyping(s: ConvState): boolean {
  return s.composerHasText && (s.phase === "listening" || s.phase === "finishing");
}

/** The status line for a running conversation; empty when there is none. */
export function phaseLabel(s: ConvState): string {
  if (s.phase === "idle") return "";
  return pausedForTyping(s) ? "Paused while you type" : PHASE_LABELS[shownPhase(s) as Exclude<Phase, "idle">];
}

/** Whether the bar offers Stop: a question is being heard or answered, or a phrase is
 *  playing. Not for the chime alone, which ends by itself in a fifth of a second; offering
 *  Stop for it would flash the button in and out while a held question waits. */
export function canStop(s: ConvState): boolean {
  switch (s.phase) {
    case "capturing":
    case "transcribing":
    case "thinking":
    case "speaking":
    case "finishing":
      return true;
    default:
      return s.voicing !== null && s.voicing !== "chime";
  }
}

/** The status a screen reader was last told, and which kind of moment it named. */
export type Announcement = { key: string; text: string };
export const NO_ANNOUNCEMENT: Announcement = { key: "", text: "" };

/** Which kind of moment a phase is, for a screen reader; null: say nothing new. Hearing and
 *  turning it into text are left out, because the user is the one speaking, and a reader
 *  talking then would be picked up by the open mic. Speaking is left out because the user
 *  hears it; the wait for its voice is still thinking, already said. Listening and finishing
 *  are one moment, "ask the next one", so the turn ending, or a noise that was not a
 *  question, does not repeat it. */
function announcedAs(s: ConvState): string | null {
  if (s.phase === "idle") return null;
  if (pausedForTyping(s)) return "paused";
  switch (shownPhase(s)) {
    case "starting": return "starting";
    case "listening":
    case "finishing": return "open";
    case "thinking": return "thinking";
    default: return null;
  }
}

/** What the chat's live region says next, given what it said last: the phase's status words
 *  when the conversation moves to a new kind of moment, otherwise the same announcement
 *  (the same object), so the region does not change and nothing is read again. */
export function nextAnnouncement(prev: Announcement, s: ConvState): Announcement {
  const key = announcedAs(s);
  if (key === null || key === prev.key) return prev;
  return { key, text: phaseLabel(s) };
}

/** The microphone's frames reach the detector only in these phases, and not while a phrase
 *  or the chime plays or the user is typing. */
export function vadRunning(s: ConvState): boolean {
  if (s.voicing) return false;
  if (s.phase === "capturing") return true;
  return (s.phase === "listening" || s.phase === "finishing") && !s.composerHasText;
}

const same = (s: ConvState): Step => ({ state: s, effects: [] });
const isTurnEvent = (s: ConvState, e: { conv: number; turn: number }) => e.conv === s.conv && e.turn === s.turn;
/** Where the conversation rests between questions: finishing while our last turn still runs. */
const rest = (s: ConvState): Phase => (s.turnDone ? "listening" : "finishing");

/** End the conversation. An answer still being written is left to finish on screen. */
function ended(s: ConvState, notice: Notice): Step {
  return {
    state: { ...initialState(), conv: s.conv + 1, turn: s.turn, clip: s.clip, notice, busy: s.busy, composerHasText: s.composerHasText },
    effects: [{ t: "release" }],
  };
}

/** Say a fixed phrase, or show it when it cannot be played. */
function say(s: ConvState, name: PhraseName, effects: Effect[]): ConvState {
  const caption = PHRASE_TEXT[name];
  if (s.speechOn && s.ready[name]) {
    effects.push({ t: "phrase", name, conv: s.conv });
    return { ...s, voicing: name, caption };
  }
  return { ...s, caption };
}

/** Play the chime: the question was heard. It is made in the browser, so it plays at once,
 *  and with spoken replies off too, as the only sound that says the question was taken.
 *  Listening waits for it (vadRunning), and its end starts the echo guard (PHRASE_DONE). */
function chime(s: ConvState, effects: Effect[]): ConvState {
  effects.push({ t: "chime", conv: s.conv });
  return { ...s, voicing: "chime" };
}

/** Ask a question as a chat turn. */
function ask(s: ConvState, text: string, effects: Effect[]): ConvState {
  const turn = s.turn + 1;
  effects.push({ t: "send", text, conv: s.conv, turn });
  return {
    ...s, phase: "thinking", turn, turnDone: false, audioDone: false, audioStarted: false,
    caption: "", pending: null, asked: text, ownSendStarting: true,
  };
}

/** A question waiting for the chat to be free goes now, if it is. It chimed when it was
 *  heard, so it is not chimed again here, nor when a refused question is sent again. */
function sendPending(s: ConvState, effects: Effect[]): ConvState {
  if (s.phase !== "listening" || !s.pending || s.busy || !s.turnDone || s.voicing) return s;
  return ask(s, s.pending, effects);
}

/** A clip that was not a question; three in a row ask again, four end it. */
function rejected(s: ConvState): Step {
  const rejects = s.rejects + 1;
  if (rejects >= VOICE_LIMITS.MAX_REJECTS_IN_ROW) return ended(s, { kind: "info", text: NOTICES.noise });
  if (s.quietExpired) return ended(s, { kind: "info", text: NOTICES.quiet });
  const effects: Effect[] = [];
  let next: ConvState = { ...s, rejects, phase: rest(s) };
  if (rejects === VOICE_LIMITS.MAX_REJECTS_IN_ROW - 1) next = say(next, "retry", effects);
  return { state: next, effects };
}

function step(s: ConvState, e: ConvEvent): Step {
  // A conversation's async results are dropped once it has ended or another has begun.
  if ("conv" in e && e.conv !== s.conv) return same(s);

  if (s.phase === "idle") {
    if (e.type === "BUSY") return { state: { ...s, busy: e.busy }, effects: [] };
    if (e.type === "COMPOSER") return { state: { ...s, composerHasText: e.hasText }, effects: [] };
    if (e.type !== "TALK") return same(s);
    const conv = s.conv + 1;
    const effects: Effect[] = [
      { t: "openMic", conv },
      { t: "timer", name: "conversation", ms: VOICE_LIMITS.MAX_CONVERSATION_MS, conv },
    ];
    if (e.speechOn) effects.push({ t: "prefetchPhrases", conv });
    return {
      state: {
        ...initialState(), phase: "starting", conv, turn: s.turn, clip: s.clip,
        speechOn: e.speechOn, boundSid: e.activeId, busy: e.busy, composerHasText: e.composerHasText,
      },
      effects,
    };
  }

  switch (e.type) {
    case "END":
      return ended(s, e.reason === "track" ? { kind: "error", text: NOTICES.micGone } : { kind: "info", text: NOTICES.ended });

    case "CONVERSATION_TIMEOUT":
      return ended(s, { kind: "info", text: NOTICES.tooLong });

    case "MIC_READY":
      if (s.phase !== "starting") return same(s);
      return {
        state: { ...s, phase: "listening" },
        effects: [{ t: "vad", op: "reset" }, { t: "timer", name: "noSpeech", ms: VOICE_LIMITS.NO_SPEECH_END_MS, conv: s.conv }],
      };

    case "MIC_FAILED":
      if (s.phase !== "starting") return same(s);
      return ended(s, { kind: "error", text: e.message });

    case "PHRASE_READY":
      return { state: { ...s, ready: { ...s.ready, [e.name]: true } }, effects: [] };

    case "ACTIVE_ID":
      // The chat moved to another conversation: this one no longer belongs on screen.
      // Our own send creating a session is the exception, and a conversation started with
      // no chat open takes the first one that opens.
      if (s.ownSendStarting || e.id === s.boundSid) return same(s);
      if (!s.boundSid) return { state: { ...s, boundSid: e.id }, effects: [] };
      return ended(s, { kind: "info", text: NOTICES.ended });

    case "BUSY": {
      const effects: Effect[] = [];
      return { state: sendPending({ ...s, busy: e.busy }, effects), effects };
    }

    case "COMPOSER": {
      const next = { ...s, composerHasText: e.hasText };
      // Typing while being heard: the user moved to the keyboard, so the clip is dropped.
      if (e.hasText && s.phase === "capturing") return { state: { ...next, phase: rest(s) }, effects: [] };
      return { state: next, effects: [] };
    }

    case "NO_SPEECH_TIMEOUT":
      // With the audio paused nothing was heard at all, and a clip being heard can never end.
      if (e.audioPaused && (s.phase === "listening" || s.phase === "capturing")) {
        return ended(s, { kind: "info", text: NOTICES.audioPaused });
      }
      if (s.phase === "listening") return ended(s, { kind: "info", text: NOTICES.quiet });
      if (s.phase === "capturing" || s.phase === "transcribing") return { state: { ...s, quietExpired: true }, effects: [] };
      // Mid-turn the user is plainly engaged; the two minutes start again.
      return { state: s, effects: [{ t: "timer", name: "noSpeech", ms: VOICE_LIMITS.NO_SPEECH_END_MS, conv: s.conv }] };

    case "VAD_START":
      if (s.phase !== "listening" && s.phase !== "finishing") return same(s);
      if (s.voicing || s.composerHasText) return same(s);
      // The tail of the assistant's own voice: forget it and keep listening.
      if (e.now - s.quietSince < VOICE_LIMITS.RESUME_GUARD_MS) return { state: s, effects: [{ t: "vad", op: "resume" }] };
      return { state: { ...s, phase: "capturing" }, effects: [] };

    case "VAD_MISFIRE":
      if (s.phase !== "capturing") return same(s);
      if (s.quietExpired) return ended(s, { kind: "info", text: NOTICES.quiet });
      return { state: { ...s, phase: rest(s) }, effects: [] };

    case "VAD_END": {
      if (s.phase !== "capturing") return same(s);
      const clip = s.clip + 1;
      return {
        state: { ...s, phase: "transcribing", clip },
        effects: [{ t: "transcribe", frames: e.frames, conv: s.conv, clip }],
      };
    }

    case "TRANSCRIBED":
    case "EMPTY":
    case "TRANSCRIBE_FAILED": {
      if (s.phase !== "transcribing" || e.clip !== s.clip) return same(s);
      if (e.type === "EMPTY" || (e.type === "TRANSCRIBED" && !acceptTranscript(e.text))) return rejected(s);
      if (e.type === "TRANSCRIBE_FAILED") {
        const failures = s.failures + 1;
        if (failures >= VOICE_LIMITS.MAX_FAILURES_IN_ROW) return ended(s, { kind: "error", text: NOTICES.voiceDown });
        if (s.quietExpired) return ended(s, { kind: "info", text: NOTICES.quiet });
        const effects: Effect[] = [];
        return { state: say({ ...s, failures, phase: rest(s) }, "retry", effects), effects };
      }
      const text = e.text.trim();
      const effects: Effect[] = [{ t: "timer", name: "noSpeech", ms: VOICE_LIMITS.NO_SPEECH_END_MS, conv: s.conv }];
      const heard: ConvState = { ...s, rejects: 0, failures: 0, quietExpired: false };
      // The chime plays here, once the words are known to be a question: noise that is
      // dropped never chimes. The last answer still finishing (or the chat busy with a typed
      // question) holds this one, to be sent when that ends, as the composer does with typing.
      if (s.busy || !s.turnDone) return { state: chime({ ...heard, pending: text, phase: rest(s) }, effects), effects };
      return { state: chime(ask(heard, text, effects), effects), effects };
    }

    case "USER_MESSAGE":
      if (!isTurnEvent(s, e)) return same(s);
      return { state: { ...s, boundSid: e.sid, ownSendStarting: false, refusals: 0 }, effects: [] };

    case "SPEECH": {
      if (!isTurnEvent(s, e) || s.phase !== "thinking") return same(s);
      const next: ConvState = { ...s, phase: "speaking", caption: e.text, audioStarted: false };
      // The event's own flag decides: the cached /ai/status may be stale.
      if (e.audio && e.token) return { state: next, effects: [{ t: "speak", token: e.token, conv: s.conv, turn: s.turn }] };
      return { state: { ...next, audioDone: true, phase: rest(next) }, effects: [] };
    }

    case "AUDIO_STARTED":
      if (!isTurnEvent(s, e) || s.phase !== "speaking" || s.audioStarted) return same(s);
      return { state: { ...s, audioStarted: true }, effects: [] };

    case "AUDIO_DONE":
    case "AUDIO_FAILED": {
      if (!isTurnEvent(s, e) || s.phase !== "speaking") return same(s);
      const effects: Effect[] = [];
      // A failed reply is still on screen as the caption; the conversation carries on.
      const next: ConvState = { ...s, audioDone: true, quietSince: e.now, phase: rest(s) };
      return { state: sendPending(next, effects), effects };
    }

    case "PHRASE_DONE": {
      if (s.voicing !== e.name) return same(s);
      const effects: Effect[] = [];
      return { state: sendPending({ ...s, voicing: null, quietSince: e.now }, effects), effects };
    }

    case "TURN_END": {
      if (!isTurnEvent(s, e)) return same(s);
      const done: ConvState = { ...s, turnDone: true, ownSendStarting: false };
      const effects: Effect[] = [];
      if (s.phase === "thinking") {
        // The turn ended without a spoken reply.
        if (e.outcome === "stopped") return { state: { ...done, phase: "listening", audioDone: true }, effects };
        if (e.outcome === "refused") {
          // The chat was busy, or could not start a chat. Held and tried once more; a
          // second refusal in a row ends the conversation rather than retrying forever.
          const refusals = s.refusals + 1;
          if (refusals >= 2) return ended(s, { kind: "error", text: NOTICES.noChat });
          const held: ConvState = { ...done, refusals, pending: s.asked, phase: "listening", audioDone: true };
          return { state: sendPending(held, effects), effects };
        }
        // "failed", or "done" with no speech event: the chat shows its own error.
        const next = say({ ...done, phase: "listening", audioDone: true }, "error", effects);
        return { state: sendPending(next, effects), effects };
      }
      if (s.phase === "finishing" || s.phase === "listening") {
        return { state: sendPending({ ...done, phase: "listening" }, effects), effects };
      }
      // Speaking: the answer plays on. Capturing or transcribing: the next question is
      // being heard, and goes as soon as it is text.
      return { state: done, effects };
    }

    case "STOP": {
      const effects: Effect[] = [];
      // Cutting the assistant off counts as it going quiet: the tail of the sound already on
      // its way to the speakers (longest on Bluetooth) must not be heard as the user.
      const cutOff = !!s.voicing || s.phase === "speaking";
      const quiet: ConvState = { ...s, pending: null, quietSince: cutOff ? e.now : s.quietSince };
      if (s.voicing) effects.push({ t: "stopAudio" });
      switch (s.phase) {
        case "capturing":
          return { state: { ...quiet, phase: rest(s) }, effects: [...effects, { t: "vad", op: "resume" }] };
        case "transcribing":
          return { state: { ...quiet, phase: rest(s), clip: s.clip + 1 }, effects: [...effects, { t: "abortTranscribe" }] };
        case "thinking":
          if (!s.voicing) effects.push({ t: "stopAudio" });
          effects.push({ t: "stopChat" });
          return { state: { ...quiet, phase: "finishing", audioDone: true }, effects };
        case "speaking":
          if (!s.voicing) effects.push({ t: "stopAudio" });
          return { state: { ...quiet, phase: rest(s), audioDone: true }, effects };
        case "listening":
        case "finishing":
          return effects.length || s.pending ? { state: quiet, effects } : same(s);
        default:
          return same(s);
      }
    }

    default:
      return same(s);
  }
}

/** The next state and the effects to carry out, in order. Whether the detector reads
 *  frames follows from the state (vadRunning), so pausing and resuming it is worked out
 *  here once, for every transition, after any reset or resume the step asked for itself. */
export function reduce(s: ConvState, e: ConvEvent): Step {
  const r = step(s, e);
  if (r.state === s || r.state.phase === "idle") return r;
  const want = vadRunning(r.state);
  let live = vadRunning(s);
  for (const x of r.effects) if (x.t === "vad") live = x.op !== "pause";
  if (want === live) return r;
  return { state: r.state, effects: [...r.effects, { t: "vad", op: want ? "resume" : "pause" }] };
}
