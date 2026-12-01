// The server calls of the AI chat's hands-free conversation:
//   GET  /ai/status                  is voice set up (transcribe), and spoken replies (speech)?
//   POST /ai/transcribe?lang=en      a WAV clip -> {"text"} (the dictation mic's route too)
//   POST /ai/speak {token}           a turn's signed `speech` token -> the reply as audio
//   GET  /ai/speak/phrases/{name}    a fixed phrase ("retry", "error") as audio
//   POST /ai/voice-live/ticket       a single-use ticket that opens the live conversation's
//                                    WebSocket (/ai/voice-live/socket) for 30 seconds
// The server builds every spoken word itself; nothing here sends text to be spoken.
import { apiFetch, apiFetchBlob } from "@/utils/api";
import type { PhraseName } from "./conversation";

export type ConversationStatus = {
  /** Speech-to-text is set up. */
  voice: boolean;
  /** Text-to-speech is set up; without it replies are shown, not spoken. */
  speech: boolean;
  /** The server knows about conversations at all. Only a backend that has them sends a
   *  `speech` key, so against an older one Talk stays hidden. */
  supported: boolean;
  /** Live conversations (Azure Voice Live over a WebSocket) are set up. */
  live: boolean;
};

const OFF: ConversationStatus = { voice: false, speech: false, supported: false, live: false };

// One status request per page load, shared by every chat on the page; asked again next
// time when it failed.
let statusRequest: Promise<ConversationStatus> | null = null;
export function conversationStatus(): Promise<ConversationStatus> {
  statusRequest ??= apiFetch<{ voice?: unknown; speech?: unknown; live?: unknown }>("/ai/status")
    .then((s) => ({
      voice: s?.voice === true, speech: s?.speech === true, supported: typeof s?.speech === "boolean", live: s?.live === true,
    }))
    .catch(() => { statusRequest = null; return OFF; });
  return statusRequest;
}

/** The words in a clip ("" when none). 422 (no words heard) and 400 (too short) come back
 *  as an ApiError with that status. */
export async function transcribeClip(blob: Blob, signal: AbortSignal): Promise<string> {
  const r = await apiFetch<{ text?: string }>("/ai/transcribe?lang=en", {
    method: "POST",
    body: blob,
    headers: { "Content-Type": "audio/wav" },
    signal,
  });
  return (r?.text || "").trim();
}

/** A spoken reply's audio, for the token its turn's `speech` event carried. */
export function fetchSpeech(token: string, signal: AbortSignal): Promise<ArrayBuffer> {
  return apiFetchBlob("/ai/speak", { method: "POST", body: JSON.stringify({ token }), signal });
}

// The phrases never change, so each is fetched once per page load. Every caller gets its own
// copy: decoding audio takes the buffer it is given away.
const phrases = new Map<PhraseName, Promise<ArrayBuffer>>();
export function fetchPhrase(name: PhraseName): Promise<ArrayBuffer> {
  let p = phrases.get(name);
  if (!p) {
    p = apiFetchBlob(`/ai/speak/phrases/${name}`, { method: "GET" });
    p.catch(() => phrases.delete(name));
    phrases.set(name, p);
  }
  return p.then((b) => b.slice(0));
}

/** The path of the live conversation's WebSocket (voice_live_ws.py). */
export const LIVE_SOCKET_PATH = "/ai/voice-live/socket";

/** A single-use ticket for the live conversation's WebSocket. Fetched over HTTPS with the
 *  user's login, because a browser cannot put a login header on a WebSocket; the ticket goes
 *  in the socket's first message, never in its URL. 503: live voice is not set up. */
export async function fetchLiveTicket(signal: AbortSignal): Promise<string> {
  const r = await apiFetch<{ ticket?: unknown }>("/ai/voice-live/ticket", { method: "POST", body: "{}", signal });
  if (typeof r?.ticket !== "string" || !r.ticket) throw new Error("The server sent no ticket.");
  return r.ticket;
}

/** Whether this browser can hold a conversation: a secure page, a microphone API and
 *  AudioWorklet (Chrome, Edge, Firefox, Safari 14.1+). */
export function canConverse(): boolean {
  return typeof window !== "undefined"
    && window.isSecureContext
    && !!navigator.mediaDevices?.getUserMedia
    && typeof AudioWorkletNode !== "undefined"
    && typeof AudioContext !== "undefined";
}
