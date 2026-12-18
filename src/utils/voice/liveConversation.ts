// The live conversation in the AI chat, as a state machine. The user taps Talk; the browser
// gets a single-use ticket over HTTPS, opens a WebSocket to our server and sends it; the
// server opens Azure Voice Live and says `ready`. From then on the microphone streams up
// (pcm.ts) and the assistant's voice streams down (streamPlayer.ts), both at once: the
// server decides when the user has finished, answers small talk itself, hands data questions
// to the chat (turnBridge.ts), and the user can talk over the assistant at any moment.
//
// reduce(state, event) returns the next state and the EFFECTS to carry out, which
// useLiveConversation does. Nothing here touches the browser, so every rule is tested under
// Node (tests/voice/liveConversation.test.mjs). As in conversation.ts, results carry the
// conversation (`conv`) they belong to, and a late one changes nothing.
//
// When live voice cannot be had (the server is not set up for it, a hospital proxy blocks
// WebSockets, the connection keeps dropping) the chat falls back to the standard
// conversation over HTTPS. Which failures make that stick for the rest of the visit is
// decided here too (afterFailure, afterDrop).
import { NOTICES, type Notice } from "./conversation";
import type { ConversationView } from "./conversationView";
import { LIVE_CLOSE, type EndedReason, type ServerMessage } from "./liveProtocol";

/** The longest the server may take from the socket's `start` to `ready`: opening Voice Live
 *  (voice_live_session.UPSTREAM_OPEN_TIMEOUT_S, 5 s), then its session.created and its
 *  session.updated (voice_live_bridge.SESSION_READY_TIMEOUT_S, 5 s each). */
const SERVER_READY_BUDGET_MS = 15000;
/** The ticket request and the socket's handshake, which come before that. */
const CONNECT_MARGIN_MS = 2000;

export const LIVE_LIMITS = {
  /** From the tap to the server's `ready`; longer, and the standard mode takes over. Shorter
   *  than the server's own budget would give up on a slow open the server would still make. */
  CONNECT_TIMEOUT_MS: SERVER_READY_BUDGET_MS + CONNECT_MARGIN_MS,
  /** The microphone goes up in pieces this long... */
  CHUNK_MS: 100,
  /** ...which at 16 kHz is this many samples. */
  CHUNK_SAMPLES: 1600,
  /** A piece is dropped rather than queued once this much is waiting to leave: on a link
   *  that slow, late audio is worse than none. */
  MAX_BUFFERED_BYTES: 65536,
  /** The assistant's voice starts this far ahead, so the next piece is there in time. */
  PLAYBACK_LEAD_MS: 60,
  /** A connection lost this soon after it opened is a network that will not keep one. */
  EARLY_DROP_MS: 30000,
  /** Connections lost, or too slow to open, in one visit before the standard mode takes over
   *  for good. */
  MAX_DROPS_PER_VISIT: 2,
  /** After End, how long the server has to close the socket itself. */
  END_GRACE_MS: 2000,
  /** When the user starts typing, this much silence goes up before the audio stops, so the
   *  server's end-of-turn detection (voice_live_session.VAD_SILENCE_MS, 500 ms) closes any
   *  turn the microphone had opened; with no audio at all it would wait for ever, and the
   *  assistant could not speak meanwhile. At least this less one CHUNK_MS piece leaves. */
  PAUSE_SILENCE_MS: 1000,
};

export type LivePhase = "idle" | "connecting" | "open" | "ending";

/** Whether conversation `conv` still wants the microphone it asked for, which is only while
 *  it is open. Once it is ending its audio has already been released, so a mic that finishes
 *  opening after that is closed at once instead of kept (its tracks would stay live). */
export function wantsMic(s: LiveState, conv: number): boolean {
  return s.conv === conv && s.phase === "open";
}

export type LiveState = {
  phase: LivePhase;
  /** Bumped when a conversation starts and when it ends. */
  conv: number;
  /** The microphone is open and streaming. */
  micReady: boolean;
  /** When the server said `ready` (performance.now() ms). */
  readyAt: number;
  /** The server's quiet limit and longest conversation, for the closing notice. */
  idleS: number;
  maxS: number;
  /** The server hears the user speaking. */
  userSpeaking: boolean;
  /** The assistant's voice is playing in this browser. */
  speaking: boolean;
  /** One of the conversation's data questions is being answered in the chat. */
  turnRunning: boolean;
  /** The last thing said, by either side. */
  caption: string;
  composerHasText: boolean;
  notice: Notice;
};

/** Why connecting failed, before `ready`. */
export type LiveFailure = "timeout" | "unavailable" | "connect" | { close: number };

export type LiveEffect =
  /** Get a ticket, open the socket and send `start`. */
  | { t: "connect"; conv: number }
  | { t: "timer"; name: "connect" | "end"; ms: number; conv: number }
  | { t: "openMic"; conv: number }
  /** Silence the assistant at once and tell the server how much of each reply was heard. */
  | { t: "flush" }
  /** The user started typing: send PAUSE_SILENCE_MS of silence, then no audio until the
   *  composer is empty again. */
  | { t: "pauseAudio" }
  /** Send a text frame. */
  | { t: "post"; frame: "stop" | "end" }
  /** Silence one reply the server took back. */
  | { t: "drop"; reply: number }
  /** Settle the data question still running in the chat. */
  | { t: "closeTurns"; how: "ended" | "dropped" }
  /** Free the microphone, the player and the timers. `handOver` keeps the AudioContext for
   *  the standard mode, which starts on it at once. */
  | { t: "release"; handOver: boolean }
  | { t: "closeSocket" }
  /** Start the standard conversation instead. */
  | { t: "fallback"; cause: LiveFailure }
  /** An open connection was lost, this long after it opened. */
  | { t: "dropped"; msSinceReady: number };

export type LiveEvent =
  | { type: "TALK"; composerHasText: boolean }
  | { type: "READY"; conv: number; now: number; idleS: number; maxS: number }
  | { type: "MIC_READY"; conv: number }
  | { type: "MIC_FAILED"; conv: number; message: string }
  /** The ticket could not be had, or the socket could not be made. */
  | { type: "CONNECT_FAILED"; conv: number }
  /** The chat took one of the conversation's questions, or finished with it (turnBridge). */
  | { type: "TURN_RUNNING"; conv: number; running: boolean }
  | { type: "SERVER"; conv: number; msg: ServerMessage }
  | { type: "CLOSED"; conv: number; code: number; now: number }
  | { type: "CONNECT_TIMEOUT"; conv: number }
  | { type: "END_TIMEOUT"; conv: number }
  | { type: "PLAYING"; conv: number }
  | { type: "PLAYBACK_IDLE"; conv: number }
  | { type: "STOP" }
  | { type: "END"; reason: "user" | "hidden" | "unmount" | "track" }
  | { type: "COMPOSER"; hasText: boolean };

export type LiveStep = { state: LiveState; effects: LiveEffect[] };

/** Closes before `ready` that mean live voice will not work from here this visit: refused
 *  input, a ticket the server would not take, a timeout, the service unavailable, or no close
 *  frame at all (a proxy that blocks WebSockets). */
const BREAKING_CLOSES = new Set<number>([
  LIVE_CLOSE.BAD_FIRST_MESSAGE, LIVE_CLOSE.BAD_TICKET, LIVE_CLOSE.FIRST_MESSAGE_TIMEOUT,
  LIVE_CLOSE.UNAVAILABLE, LIVE_CLOSE.ABNORMAL,
]);

/** Whether live voice still works on this page visit, and how often it has dropped. */
export type LiveHealth = { broken: boolean; drops: number };
export const HEALTHY: LiveHealth = { broken: false, drops: 0 };

/** One more connection lost or too slow; `soon` makes this one enough on its own. */
function countDrop(h: LiveHealth, soon: boolean): LiveHealth {
  const drops = h.drops + 1;
  return { drops, broken: h.broken || soon || drops >= LIVE_LIMITS.MAX_DROPS_PER_VISIT };
}

/** Live voice failed to connect. This tap falls back to the standard mode either way; the
 *  failures that will happen again make it stick for the rest of the visit. A timeout may be
 *  one slow (cold) open, so it counts like a drop instead. */
export function afterFailure(h: LiveHealth, cause: LiveFailure): LiveHealth {
  if (cause === "timeout") return countDrop(h, false);
  const sticks = typeof cause === "string" || BREAKING_CLOSES.has(cause.close);
  return sticks && !h.broken ? { ...h, broken: true } : h;
}

/** An open connection was lost. Twice in a visit, or once soon after it opened, and the
 *  standard mode takes over for good. */
export function afterDrop(h: LiveHealth, msSinceReady: number): LiveHealth {
  return countDrop(h, msSinceReady < LIVE_LIMITS.EARLY_DROP_MS);
}

/** "two minutes", "45 seconds": a limit the server sent, in words for a notice. */
export function durationWords(seconds: number): string {
  if (seconds < 60) return `${seconds} seconds`;
  const m = Math.round(seconds / 60);
  return m === 1 ? "a minute" : `${m} minutes`;
}

export const LIVE_NOTICES = {
  ended: NOTICES.ended,
  dropped: "The live conversation was cut off. Tap Talk to start again.",
  notApproved: "Your account isn't approved to use the assistant yet.",
  replaced: "Conversation ended because you started one somewhere else.",
  upstream: "Conversation ended because the voice service stopped responding.",
  slowLink: "Conversation ended because the connection was too slow for live voice.",
};

/** How a conversation the server ended says so. */
function endedNotice(s: LiveState, reason: EndedReason): Notice {
  switch (reason) {
    case "idle": return { kind: "info", text: `Conversation ended after ${durationWords(s.idleS)} of quiet.` };
    case "max_length": return { kind: "info", text: `Conversation ended after ${durationWords(s.maxS)}. Tap Talk to carry on.` };
    case "replaced": return { kind: "info", text: LIVE_NOTICES.replaced };
    case "upstream": return { kind: "error", text: LIVE_NOTICES.upstream };
    case "slow_link": return { kind: "error", text: LIVE_NOTICES.slowLink };
    case "revoked": return { kind: "error", text: LIVE_NOTICES.notApproved };
    case "user": return { kind: "info", text: LIVE_NOTICES.ended };
  }
}

export function initialLiveState(): LiveState {
  return {
    phase: "idle", conv: 0, micReady: false, readyAt: 0, idleS: 0, maxS: 0,
    userSpeaking: false, speaking: false, turnRunning: false, caption: "",
    composerHasText: false, notice: null,
  };
}

const same = (s: LiveState): LiveStep => ({ state: s, effects: [] });

/** The conversation is over; the next one starts clean. */
function over(s: LiveState, notice: Notice, effects: LiveEffect[]): LiveStep {
  return { state: { ...initialLiveState(), conv: s.conv + 1, composerHasText: s.composerHasText, notice }, effects };
}

/** Connecting failed: the standard mode starts on the same AudioContext, with no notice. */
function fallBack(s: LiveState, cause: LiveFailure): LiveStep {
  return over(s, null, [{ t: "closeSocket" }, { t: "release", handOver: true }, { t: "fallback", cause }]);
}

/** End the conversation from this side: tell the server, free the audio, and give the server
 *  a moment to close the socket itself (it sends `ended` first). */
function endHere(s: LiveState, notice: Notice): LiveStep {
  return {
    state: { ...s, phase: "ending", micReady: false, userSpeaking: false, speaking: false, turnRunning: false, notice },
    effects: [
      { t: "post", frame: "end" }, { t: "closeTurns", how: "ended" }, { t: "release", handOver: false },
      { t: "timer", name: "end", ms: LIVE_LIMITS.END_GRACE_MS, conv: s.conv },
    ],
  };
}

function onServer(s: LiveState, msg: ServerMessage): LiveStep {
  if (s.phase === "connecting") {
    // Before `ready` only a refusal means anything; the close that follows it is ignored.
    return msg.type === "unavailable" ? fallBack(s, "unavailable") : same(s);
  }
  if (s.phase === "ending") {
    // The server's own word that it ended; the close comes next.
    return msg.type === "ended" ? over(s, s.notice, [{ t: "closeSocket" }]) : same(s);
  }
  switch (msg.type) {
    case "user_speaking":
      // Whatever the assistant was saying stops at once.
      return { state: { ...s, userSpeaking: true, speaking: false }, effects: [{ t: "flush" }] };
    case "user_stopped":
      return { state: { ...s, userSpeaking: false }, effects: [] };
    case "user_transcript":
      return msg.text.trim() ? { state: { ...s, caption: `You: ${msg.text.trim()}` }, effects: [] } : same(s);
    case "assistant_transcript":
      return msg.text.trim() ? { state: { ...s, caption: msg.text.trim() }, effects: [] } : same(s);
    case "playback_stop":
      return { state: s, effects: [{ t: "drop", reply: msg.reply }] };
    case "ended":
      return over(s, endedNotice(s, msg.reason), [
        { t: "closeTurns", how: msg.reason === "user" ? "ended" : "dropped" },
        { t: "release", handOver: false }, { t: "closeSocket" },
      ]);
    default:
      return same(s);
  }
}

export function reduce(s: LiveState, e: LiveEvent): LiveStep {
  if ("conv" in e && e.conv !== s.conv) return same(s);

  if (s.phase === "idle") {
    if (e.type === "COMPOSER") return { state: { ...s, composerHasText: e.hasText }, effects: [] };
    if (e.type !== "TALK") return same(s);
    const conv = s.conv + 1;
    return {
      state: { ...initialLiveState(), phase: "connecting", conv, composerHasText: e.composerHasText },
      effects: [{ t: "connect", conv }, { t: "timer", name: "connect", ms: LIVE_LIMITS.CONNECT_TIMEOUT_MS, conv }],
    };
  }

  switch (e.type) {
    case "COMPOSER": {
      const pausing = e.hasText && !s.composerHasText && s.phase === "open";
      return { state: { ...s, composerHasText: e.hasText }, effects: pausing ? [{ t: "pauseAudio" }] : [] };
    }

    case "READY":
      if (s.phase !== "connecting") return same(s);
      return {
        state: { ...s, phase: "open", readyAt: e.now, idleS: e.idleS, maxS: e.maxS },
        effects: [{ t: "openMic", conv: s.conv }],
      };

    case "MIC_READY":
      return s.phase === "open" ? { state: { ...s, micReady: true }, effects: [] } : same(s);

    case "MIC_FAILED":
      return s.phase === "open" ? endHere(s, { kind: "error", text: e.message }) : same(s);

    case "CONNECT_FAILED":
      return s.phase === "connecting" ? fallBack(s, "connect") : same(s);

    case "TURN_RUNNING":
      return s.phase === "open" ? { state: { ...s, turnRunning: e.running }, effects: [] } : same(s);

    case "CONNECT_TIMEOUT":
      return s.phase === "connecting" ? fallBack(s, "timeout") : same(s);

    case "SERVER":
      return onServer(s, e.msg);

    case "CLOSED":
      if (s.phase === "connecting") {
        // Not approved here is not approved anywhere: no fallback, just the reason.
        if (e.code === LIVE_CLOSE.NOT_APPROVED) {
          return over(s, { kind: "error", text: LIVE_NOTICES.notApproved }, [{ t: "release", handOver: false }]);
        }
        return fallBack(s, { close: e.code });
      }
      if (s.phase === "ending") return over(s, s.notice, []);
      // Open, and the server never said it was ending: the connection was lost.
      return over(s, { kind: "error", text: LIVE_NOTICES.dropped }, [
        { t: "closeTurns", how: "dropped" }, { t: "release", handOver: false },
        { t: "dropped", msSinceReady: e.now - s.readyAt },
      ]);

    case "END_TIMEOUT":
      return s.phase === "ending" ? over(s, s.notice, [{ t: "closeSocket" }]) : same(s);

    case "PLAYING":
      return s.phase === "open" ? { state: { ...s, speaking: true }, effects: [] } : same(s);

    case "PLAYBACK_IDLE":
      return s.speaking ? { state: { ...s, speaking: false }, effects: [] } : same(s);

    case "STOP":
      if (s.phase !== "open") return same(s);
      return { state: { ...s, speaking: false }, effects: [{ t: "flush" }, { t: "post", frame: "stop" }] };

    case "END":
      if (s.phase === "ending") return same(s);
      if (s.phase === "connecting") {
        return over(s, { kind: "info", text: LIVE_NOTICES.ended }, [
          { t: "closeSocket" }, { t: "release", handOver: false },
        ]);
      }
      return endHere(s, e.reason === "track"
        ? { kind: "error", text: NOTICES.micGone }
        : { kind: "info", text: LIVE_NOTICES.ended });

    default:
      return same(s);
  }
}

/** What the live conversation is doing, in words. While a question is worked on nothing is said,
 *  so "Thinking…" (shimmering, as the standard mode's) is the wait until the answer is heard. */
export const LIVE_LABELS = {
  connecting: "Connecting…",
  listening: "Listening",
  thinking: "Thinking…",
  speaking: "Speaking",
  typing: "Paused while you type",
  ending: "Ending…",
};

type Moment = keyof typeof LIVE_LABELS | "hearing";

function moment(s: LiveState): Moment | null {
  if (s.phase === "idle") return null;
  if (s.phase === "ending") return "ending";
  if (s.phase === "connecting" || !s.micReady) return "connecting";
  if (s.speaking) return "speaking";
  // While the user types nothing is sent, so the server's "speaking" is the moment before.
  if (s.userSpeaking && !s.composerHasText) return "hearing";
  if (s.turnRunning) return "thinking";
  return s.composerHasText ? "typing" : "listening";
}

/** Which moments a screen reader is told about: not while the user or the assistant speaks
 *  (it would talk over them, into the open mic), nor the moment it ends (the notice says it). */
const ANNOUNCED: Partial<Record<Moment, string>> = {
  connecting: "starting", listening: "open", thinking: "thinking", typing: "paused",
};

/** The live conversation as the chat shows it. */
export function liveView(s: LiveState): ConversationView {
  const m = moment(s);
  return {
    active: m !== null,
    label: m === null ? "" : m === "hearing" ? LIVE_LABELS.listening : LIVE_LABELS[m],
    indicator: m === "listening" ? "meter" : m === "hearing" ? "meter-hot" : m === "speaking" ? "dot-speaking" : "dot",
    thinking: m === "thinking",
    caption: m === null ? "" : s.caption,
    pending: null,
    canStop: m !== null && m !== "ending" && (s.turnRunning || s.speaking),
    ownTurn: m !== null && s.turnRunning,
    announce: m === null ? null : ANNOUNCED[m] ?? null,
    unspoken: "",
    notice: s.notice,
    note: "",
  };
}
