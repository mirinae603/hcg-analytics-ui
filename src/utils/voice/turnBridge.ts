// Carries the live conversation's data questions into the chat. The server's voice model
// hands a data question to the analysis, and the analysis runs as an ordinary chat turn:
// the server sends turn_start, the browser asks it through the chat's own send() with this
// bridge as the transport, and the turn's events come back over the socket (turn_event) to
// be drawn exactly as a typed answer's are, ending with turn_end.
//
//   turn_start ─> send(question, {transport}) ─> transport ─> turn_ack {session_id, context}
//   turn_event ─> the chat draws it          turn_end ─> the transport settles
//
// The chat picks (or creates) the session as it does for a typed question, and the ack tells
// the server which one, so the answer is saved where it is shown. A question the chat cannot
// take (it is answering another, or no chat could be started) is acked as refused, and the
// server says so aloud. One bridged turn runs at a time; a turn_start that arrives before the
// last one has finished in the chat waits for it.
//
// The chat's Stop (or its idle watchdog) cancels the turn on the server and silences the
// conversation (onCancel), but the turn settles only when the server says how it ended: one
// not yet answered ends `stopped` at once, while an answered one is only silenced, goes on to
// be saved and ends `done`, so its last events (the saved reply) still reach the chat.
//
// No sockets or React here: the hook passes in send() and a way to post a frame, so every
// rule is tested under Node (tests/voice/turnBridge.test.mjs).
import type { TurnOutcome, TurnTransport } from "@/context/AiChatContext";
import { cancelMessage, turnAckMessage, type LiveTurnEvent, type LiveTurnOutcome } from "./liveProtocol";

export type TurnBridge = {
  turnStart(turn: number, question: string): void;
  turnEvent(turn: number, event: LiveTurnEvent): void;
  turnEnd(turn: number, outcome: LiveTurnOutcome): void;
  /** The conversation is over: the user ended it ("ended", the turn reads as stopped) or the
   *  socket was lost ("dropped", the turn reads as failed). */
  close(how: "ended" | "dropped"): void;
};

type Settle = { onEvent: (ev: LiveTurnEvent) => void; resolve: () => void; reject: (e: Error) => void };

type Running = {
  turn: number;
  /** The chat has started the turn and the ack has been sent. */
  acked: boolean;
  /** After the chat's Stop: settles the turn as stopped if the server never says how it ended. */
  giveUp: ReturnType<typeof setTimeout> | null;
  /** The transport's promise, while the chat waits on it. */
  live: Settle | null;
  /** How the turn ended before the chat reached the transport; it fails at once there. */
  early: Error | null;
  /** The chat took it (onRunning(true) was said). */
  ran: boolean;
};

/** How a stopped turn settles: the chat reads an AbortError as "stopped", not as a failure. */
const stopped = () => new DOMException("The question was stopped.", "AbortError");
const failed = (why: string) => new Error(why);

/** How long a turn the chat stopped waits for the server's turn_end before it reads as
 *  stopped anyway. An answered turn ends once it is saved, after the analysis's wait for
 *  follow-up suggestions: the server allows that ANSWERED_TAIL_WAIT_S (15 s,
 *  voice_live_bridge.py); a little more here so the server's own word normally wins. */
export const CANCEL_SETTLE_MS = 17000;

export function createTurnBridge({ ask, post, onRunning, onCancel }: {
  /** Asks `question` as a chat turn (AiChatContext send) through `transport`; `onEnd` runs
   *  once when the chat has finished with it, including when it refused it. */
  ask: (question: string, transport: TurnTransport, onEnd: (outcome: TurnOutcome) => void) => void;
  /** Sends a text frame to the server. */
  post: (frame: string) => void;
  /** The chat has taken one of the conversation's questions (true), or finished with it
   *  (false). A question the chat refused never runs. */
  onRunning: (running: boolean) => void;
  /** The chat stopped one of the conversation's questions: silence the conversation too. */
  onCancel: () => void;
}): TurnBridge {
  let running: Running | null = null;
  let queued: { turn: number; question: string } | null = null;
  let closed = false;

  const settle = (cur: Running, error: Error | null) => {
    if (cur.giveUp) clearTimeout(cur.giveUp);
    cur.giveUp = null;
    const live = cur.live;
    cur.live = null;
    if (!live) {
      if (!cur.acked) cur.early = error ?? failed("The question ended before the chat took it.");
      return;
    }
    if (error) live.reject(error);
    else live.resolve();
  };

  const begin = (turn: number, question: string) => {
    const cur: Running = { turn, acked: false, giveUp: null, live: null, early: null, ran: false };
    running = cur;

    const transport: TurnTransport = ({ context, sessionId }, onEvent, signal) => new Promise<void>((resolve, reject) => {
      if (cur.early) { reject(cur.early); return; }
      const id = Number(sessionId);
      if (!Number.isSafeInteger(id)) {
        cur.acked = true;
        post(turnAckMessage(turn, null));
        reject(failed("The chat has no saved session to answer into."));
        return;
      }
      cur.acked = true;
      post(turnAckMessage(turn, { sessionId: id, context }));
      cur.live = { onEvent, resolve, reject };
      cur.ran = true;
      onRunning(true);
      const abort = () => {
        if (!cur.live) return;
        post(cancelMessage(turn));
        onCancel();
        // Settled by the server's turn_end (see the top of this file), or by this.
        cur.giveUp = setTimeout(() => settle(cur, stopped()), CANCEL_SETTLE_MS);
      };
      if (signal.aborted) abort();
      else signal.addEventListener("abort", abort, { once: true });
    });

    const onEnd = () => {
      // The chat never reached the transport: it was busy, or could not start a chat.
      if (!cur.acked && !cur.early && !closed) post(turnAckMessage(turn, null));
      cur.acked = true;
      cur.live = null;
      if (cur.ran) onRunning(false);
      if (running === cur) running = null;
      const next = queued;
      queued = null;
      if (next && !closed) begin(next.turn, next.question);
    };

    ask(question, transport, onEnd);
  };

  return {
    turnStart(turn, question) {
      if (closed) return;
      if (!running) { begin(turn, question); return; }
      // Only the newest waits; one it replaces is refused, and the server says so.
      if (queued) post(turnAckMessage(queued.turn, null));
      queued = { turn, question };
    },
    turnEvent(turn, event) {
      if (running?.turn === turn) running.live?.onEvent(event);
    },
    turnEnd(turn, outcome) {
      if (queued?.turn === turn) { queued = null; return; }
      if (running?.turn !== turn) return;
      settle(running, outcome === "done" ? null : outcome === "stopped" ? stopped() : failed("The question could not be answered."));
    },
    close(how) {
      closed = true;
      queued = null;
      if (running) settle(running, how === "ended" ? stopped() : failed("The live conversation was cut off."));
    },
  };
}
