// The messages of the live conversation's WebSocket (/ai/voice-live/socket), both ways, as
// the server defines them (app/api/voice_live_ws.py, app/ai/voice_live_bridge.py). Text
// frames are JSON control messages; binary frames are audio (pcm.ts). Nothing here touches
// a socket: parseServerMessage reads a frame, and the builders make the frames the browser
// sends. Tested under Node (tests/voice/liveProtocol.test.mjs).

/** The socket's close codes (voice_live_ws.CLOSE_*). */
export const LIVE_CLOSE = {
  NORMAL: 1000,
  /** No close frame: the network, a proxy, or a refused handshake (a foreign origin). */
  ABNORMAL: 1006,
  /** A server fault, or Voice Live dropping after `ready`. */
  INTERNAL: 1011,
  BAD_FIRST_MESSAGE: 4400,
  /** The ticket was bad, expired or used, or the user is unknown. */
  BAD_TICKET: 4401,
  NOT_APPROVED: 4403,
  FIRST_MESSAGE_TIMEOUT: 4408,
  /** The same user started a newer conversation. */
  REPLACED: 4409,
  UNAVAILABLE: 4503,
} as const;

export type UnavailableReason = "not_configured" | "upstream" | "busy";
export type EndedReason = "idle" | "max_length" | "replaced" | "upstream" | "user" | "slow_link" | "revoked";
export type LiveTurnOutcome = "done" | "stopped" | "failed";
/** One event of a chat turn, exactly as a typed turn streams it (AiChatContext TurnEvent). */
export type LiveTurnEvent = { type: string; [k: string]: unknown };

export type ServerMessage =
  | { type: "ready"; conversation: string; input_rate: number; output_rate: number; idle_s: number; max_s: number }
  | { type: "unavailable"; reason: UnavailableReason }
  | { type: "user_speaking" }
  | { type: "user_stopped" }
  | { type: "user_transcript"; text: string }
  | { type: "reply_start"; reply: number }
  | { type: "reply_audio_done"; reply: number }
  | { type: "assistant_transcript"; reply: number; text: string }
  | { type: "reply_end"; reply: number; status: string }
  | { type: "playback_stop"; reply: number }
  | { type: "turn_start"; turn: number; question: string }
  | { type: "turn_event"; turn: number; event: LiveTurnEvent }
  | { type: "turn_end"; turn: number; outcome: LiveTurnOutcome }
  | { type: "ended"; reason: EndedReason };

const UNAVAILABLE: readonly UnavailableReason[] = ["not_configured", "upstream", "busy"];
const ENDED: readonly EndedReason[] = ["idle", "max_length", "replaced", "upstream", "user", "slow_link", "revoked"];
const OUTCOMES: readonly LiveTurnOutcome[] = ["done", "stopped", "failed"];

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const count = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
const str = (v: unknown): v is string => typeof v === "string";
const oneOf = <T extends string>(list: readonly T[], v: unknown): v is T => typeof v === "string" && (list as readonly string[]).includes(v);

/** A text frame from the server as a message, or null for anything this browser does not
 *  know (not JSON, an unknown type, a field of the wrong kind), which is ignored. */
export function parseServerMessage(raw: string): ServerMessage | null {
  let m: unknown;
  try { m = JSON.parse(raw); } catch { return null; }
  if (!isObj(m)) return null;
  switch (m.type) {
    case "ready":
      return str(m.conversation) && count(m.input_rate) && count(m.output_rate) && count(m.idle_s) && count(m.max_s)
        ? { type: "ready", conversation: m.conversation, input_rate: m.input_rate, output_rate: m.output_rate, idle_s: m.idle_s, max_s: m.max_s }
        : null;
    case "unavailable":
      return oneOf(UNAVAILABLE, m.reason) ? { type: "unavailable", reason: m.reason } : null;
    case "user_speaking":
    case "user_stopped":
      return { type: m.type };
    case "user_transcript":
      return str(m.text) ? { type: "user_transcript", text: m.text } : null;
    case "reply_start":
    case "reply_audio_done":
    case "playback_stop":
      return count(m.reply) ? { type: m.type, reply: m.reply } : null;
    case "assistant_transcript":
      return count(m.reply) && str(m.text) ? { type: "assistant_transcript", reply: m.reply, text: m.text } : null;
    case "reply_end":
      return count(m.reply) && str(m.status) ? { type: "reply_end", reply: m.reply, status: m.status } : null;
    case "turn_start":
      return count(m.turn) && str(m.question) ? { type: "turn_start", turn: m.turn, question: m.question } : null;
    case "turn_event":
      return count(m.turn) && isObj(m.event) && str(m.event.type)
        ? { type: "turn_event", turn: m.turn, event: m.event as LiveTurnEvent }
        : null;
    case "turn_end":
      return count(m.turn) && oneOf(OUTCOMES, m.outcome) ? { type: "turn_end", turn: m.turn, outcome: m.outcome } : null;
    case "ended":
      return oneOf(ENDED, m.reason) ? { type: "ended", reason: m.reason } : null;
    default:
      return null;
  }
}

// ── what the browser sends ──────────────────────────────────────────────────────────

/** The first frame: the single-use ticket from POST /ai/voice-live/ticket. Never in the URL. */
export const startMessage = (ticket: string) => JSON.stringify({ type: "start", ticket });

/** The chat took the turn into session `sessionId`, read against `context`; or it could not
 *  (another question is being answered, or no chat could be started). */
export const turnAckMessage = (turn: number, ack: { sessionId: number; context: unknown } | null) => JSON.stringify(
  ack ? { type: "turn_ack", turn, accepted: true, session_id: ack.sessionId, context: ack.context ?? null }
    : { type: "turn_ack", turn, accepted: false },
);

/** The chat's own Stop, or its watchdog, abandoned the turn. */
export const cancelMessage = (turn: number) => JSON.stringify({ type: "cancel", turn });

/** How much of each discarded reply was heard. */
export const playedMessage = (replies: { reply: number; ms: number }[]) => JSON.stringify({ type: "played", replies });

/** Everything sent up to `reply` has been played. */
export const playbackIdleMessage = (reply: number) => JSON.stringify({ type: "playback_idle", reply });

/** The bar's Stop (playback already flushed and reported). */
export const stopMessage = () => JSON.stringify({ type: "stop" });

/** The conversation is over: End, Esc, the page hidden or the chat closed. */
export const endMessage = () => JSON.stringify({ type: "end" });
