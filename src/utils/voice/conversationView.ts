// What the chat shows of a hands-free conversation, whichever kind is running: the live one
// over a WebSocket (liveConversation.ts liveView) or the standard one over HTTPS
// (conversation.ts, fallbackView here). The bar (ConversationBar), the composer and the
// chat's screen-reader regions read only this, so they never need to know which mode is on.
// Plain functions, tested under Node (tests/voice/conversationView.test.mjs).
import {
  announceKey, canStop, ownTurnRunning, pausedForTyping, phaseLabel, shownCaption, shownPhase,
  type ConvState, type Notice,
} from "./conversation";

export type ConversationView = {
  /** A conversation is running: the bar is shown and Talk is not. */
  active: boolean;
  /** The status line. */
  label: string;
  /** What sits before the label: the level meter while it listens (hot while it hears the
   *  user), otherwise a dot (green while the assistant speaks). */
  indicator: "meter" | "meter-hot" | "dot" | "dot-speaking";
  /** The answer is being worked out: the label shimmers, as the chat's thinking line does. */
  thinking: boolean;
  /** The line under the label: what was last said. */
  caption: string;
  /** A question heard while the last one finishes, sent when it does. */
  pending: string | null;
  /** Stop is offered. */
  canStop: boolean;
  /** The conversation's own question is being answered, so the bar carries the progress and
   *  the chat leaves its own thinking line out. */
  ownTurn: boolean;
  /** Which kind of moment this is for a screen reader; null: say nothing new. */
  announce: string | null;
  /** A reply's words for the screen reader when they are not spoken aloud. */
  unspoken: string;
  /** How the last conversation ended, once it has. */
  notice: Notice;
  /** A quiet line under the label, such as why the standard mode is in use. */
  note: string;
};

/** The caption line when the server has no spoken replies. */
export const SPEECH_OFF_NOTE = "Spoken replies are off on this server, so the reply is shown here.";

/** The standard (HTTPS) conversation as the chat shows it. */
export function fallbackView(s: ConvState): ConversationView {
  const active = s.phase !== "idle";
  const hearing = (s.phase === "listening" || s.phase === "capturing") && !pausedForTyping(s);
  const shown = shownPhase(s);
  return {
    active,
    label: phaseLabel(s),
    indicator: hearing ? (s.phase === "capturing" ? "meter-hot" : "meter") : shown === "speaking" ? "dot-speaking" : "dot",
    thinking: shown === "thinking",
    caption: active ? shownCaption(s) || (s.speechOn ? "" : SPEECH_OFF_NOTE) : "",
    pending: s.pending,
    canStop: canStop(s),
    ownTurn: ownTurnRunning(s),
    announce: announceKey(s),
    unspoken: active && !s.speechOn ? s.caption : "",
    notice: s.notice,
    note: "",
  };
}

/** The status a screen reader was last told, and which kind of moment it named. */
export type Announcement = { key: string; text: string };
export const NO_ANNOUNCEMENT: Announcement = { key: "", text: "" };

/** What the chat's live region says next, given what it said last: the status line when the
 *  conversation moves to a new kind of moment, otherwise the same announcement (the same
 *  object), so the region does not change and nothing is read again. */
export function nextAnnouncement(prev: Announcement, v: ConversationView): Announcement {
  const key = v.active ? v.announce : null;
  if (key === null || key === prev.key) return prev;
  return { key, text: v.label };
}
