"use client";
// The live conversation in the AI chat, wired to the browser. The rules live in
// src/utils/voice/liveConversation.ts (a pure state machine); this hook owns what they act
// on (the WebSocket, the microphone, the player, the bridge into the chat, timers) and
// carries out the effects each transition returns, in order, as it happens.
//
//   mic ─ capture worklet (16 kHz) ─ PcmChunker (100 ms) ─ PCM16 ─> socket ─> our server ─> Voice Live
//   speakers <─ streamPlayer <─ PCM16 24 kHz <─ socket <─ our server <─ Voice Live
//   chat <─ turnBridge <─ turn_start / turn_event / turn_end
//
// The AudioContext is useTalk's: made and unlocked inside the Talk tap. Until the server says
// `ready` nothing else is opened on it, so when connecting fails it is handed back untouched
// and the standard conversation starts on it (onFallback). The microphone opens after
// `ready`, and closing it closes the context (micCapture.ts), so the player is closed first
// and the microphone last, and never while the conversation goes on: while the user types,
// the microphone stays open and its audio is not sent (a moment of silence goes first, so the
// server closes any turn it had heard begin).
//
// Unlike the standard conversation, switching chats does not end this one: each data
// question goes to whichever chat is open when it is asked.
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { useAiChat, type TurnOutcome, type TurnTransport } from "@/context/AiChatContext";
import { wsUrl } from "@/utils/api";
import { micError } from "@/components/ai/VoiceButton";
import { useConversationExits, useLevelMeter } from "@/hooks/useConversationExits";
import { ctxPaused } from "@/utils/voice/audioUnlock";
import {
  initialLiveState, liveView, reduce, wantsMic, LIVE_LIMITS,
  type LiveEffect, type LiveEvent, type LiveFailure, type LiveState,
} from "@/utils/voice/liveConversation";
import { endMessage, parseServerMessage, playedMessage, playbackIdleMessage, startMessage, stopMessage } from "@/utils/voice/liveProtocol";
import { openMic, StaleMic, WorkletError, type MicHandle } from "@/utils/voice/micCapture";
import { floatToPcm16, meterLevel, pcm16ToFloat, LIVE_INPUT_RATE, LIVE_OUTPUT_RATE, PcmChunker } from "@/utils/voice/pcm";
import { createStreamPlayer, type StreamPlayer } from "@/utils/voice/streamPlayer";
import { createTurnBridge, type TurnBridge } from "@/utils/voice/turnBridge";
import { fetchLiveTicket, LIVE_SOCKET_PATH } from "@/utils/voice/voiceApi";

type Resources = {
  ctx: AudioContext | null;
  socket: WebSocket | null;
  ticket: AbortController | null;
  mic: MicHandle | null;
  player: StreamPlayer | null;
  bridge: TurnBridge | null;
  chunker: PcmChunker;
  /** The reply the audio frames now arriving belong to (the last reply_start). */
  reply: number | null;
  timers: Map<"connect" | "end", ReturnType<typeof setTimeout>>;
  level: number;
  /** Samples of silence still to send for the pause the user's typing began. */
  pauseSilence: number;
};

const freshResources = (): Resources => ({
  ctx: null, socket: null, ticket: null, mic: null, player: null, bridge: null,
  chunker: new PcmChunker(LIVE_LIMITS.CHUNK_SAMPLES), reply: null, timers: new Map(), level: 0, pauseSilence: 0,
});

/** LIVE_LIMITS.PAUSE_SILENCE_MS of microphone audio, in samples. */
const PAUSE_SILENCE_SAMPLES = (LIVE_INPUT_RATE * LIVE_LIMITS.PAUSE_SILENCE_MS) / 1000;

export function useLiveConversation({ composerHasText, rootRef, onFallback, onDropped }: {
  /** The composer holds text: the microphone's audio is not sent while the user types. */
  composerHasText: boolean;
  /** The chat's root element, for Esc (useConversationExits). */
  rootRef: RefObject<HTMLElement | null>;
  /** Connecting failed: start the standard conversation on this (still unlocked) context. */
  onFallback: (ctx: AudioContext | null, cause: LiveFailure) => void;
  /** An open connection was lost, this long after it opened. */
  onDropped: (msSinceReady: number) => void;
}) {
  const { send } = useAiChat();
  /** The browser has paused the conversation's audio; a tap in the bar resumes it. */
  const [audioPaused, setAudioPaused] = useState(false);
  const [, setTick] = useState(0);
  const stateRef = useRef<LiveState>(initialLiveState());
  const res = useRef<Resources>(freshResources());
  const levelRef = useRef<HTMLElement | null>(null);

  // The latest of everything the effects read, so the dispatcher itself never changes.
  const latest = useRef({ send, onFallback, onDropped });
  latest.current = { send, onFallback, onDropped };

  const queue = useRef<LiveEvent[]>([]);
  const running = useRef(false);
  const runRef = useRef<(fx: LiveEffect) => void>(() => {});

  /** Run one event through the state machine, then its effects, as useVoiceConversation does.
   *  An effect that dispatches is queued behind the current one, never nested. */
  const dispatch = useCallback((e: LiveEvent) => {
    queue.current.push(e);
    if (running.current) return;
    running.current = true;
    try {
      while (queue.current.length) {
        const ev = queue.current.shift() as LiveEvent;
        const prev = stateRef.current;
        const { state, effects } = reduce(prev, ev);
        stateRef.current = state;
        for (const fx of effects) {
          try { runRef.current(fx); } catch { /* one failed effect must not strand the rest */ }
        }
        if (state !== prev) setTick((n) => n + 1);
      }
    } finally {
      running.current = false;
    }
  }, []);

  const isCurrent = useCallback((conv: number) => stateRef.current.conv === conv && stateRef.current.phase !== "idle", []);

  /** A text frame to the server, when the socket is open; dropped otherwise. */
  const post = useCallback((frame: string) => {
    const ws = res.current.socket;
    if (ws?.readyState === WebSocket.OPEN) ws.send(frame);
  }, []);

  /** The socket, without its handlers (its close must not be reported), closed. */
  const closeSocket = useCallback(() => {
    const ws = res.current.socket;
    res.current.socket = null;
    if (!ws) return;
    ws.onopen = ws.onmessage = ws.onerror = ws.onclose = null;
    try { ws.close(1000); } catch { /* already closed */ }
  }, []);

  /** Frees the audio and the timers. With `handOver` the context is left as it is (the
   *  standard conversation takes it) and returned; otherwise it is closed. */
  const release = useCallback((handOver: boolean): AudioContext | null => {
    const r = res.current;
    r.timers.forEach((t) => clearTimeout(t));
    r.timers.clear();
    r.ticket?.abort("ended");
    r.ticket = null;
    r.player?.close();
    r.player = null;
    // Closing the microphone closes the context too (micCapture.ts): after the player.
    r.mic?.close();
    r.mic = null;
    r.chunker.reset();
    r.reply = null;
    r.level = 0;
    r.pauseSilence = 0;
    const ctx = r.ctx;
    r.ctx = null;
    setAudioPaused(false);
    if (!ctx) return null;
    ctx.onstatechange = null;
    if (handOver) return ctx;
    if (ctx.state !== "closed") void ctx.close().catch(() => { /* already closing */ });
    return null;
  }, []);
  /** The context released for the standard conversation, until the fallback takes it. */
  const handedOver = useRef<AudioContext | null>(null);

  /** One 100 ms piece of the microphone, to the server; dropped on a link too slow to keep up. */
  const sendAudio = useCallback((chunk: Float32Array) => {
    const ws = res.current.socket;
    if (ws?.readyState !== WebSocket.OPEN || ws.bufferedAmount > LIVE_LIMITS.MAX_BUFFERED_BYTES) return;
    ws.send(floatToPcm16(chunk));
  }, []);

  /** A message from the server: audio to the player, the chat's turns to the bridge, the
   *  rest to the state machine. */
  const onSocketMessage = useCallback((conv: number, data: unknown) => {
    const r = res.current;
    if (data instanceof ArrayBuffer) {
      if (r.reply !== null && isCurrent(conv)) r.player?.push(r.reply, pcm16ToFloat(data));
      return;
    }
    if (typeof data !== "string") return;
    const msg = parseServerMessage(data);
    if (!msg) return;
    switch (msg.type) {
      case "ready":
        // The rates are the protocol's; a server that says otherwise is not one this browser
        // can talk to.
        if (msg.input_rate !== LIVE_INPUT_RATE || msg.output_rate !== LIVE_OUTPUT_RATE) {
          dispatch({ type: "SERVER", conv, msg: { type: "unavailable", reason: "upstream" } });
          return;
        }
        dispatch({ type: "READY", conv, now: performance.now(), idleS: msg.idle_s, maxS: msg.max_s });
        return;
      case "reply_start":
        r.reply = msg.reply;
        return;
      case "reply_audio_done":
      case "reply_end":
        // Either means the server has sent all of the reply. A reply cancelled upstream ends
        // with reply_end alone; left open, the player would never report itself idle.
        r.player?.complete(msg.reply);
        return;
      case "turn_start":
        r.bridge?.turnStart(msg.turn, msg.question);
        return;
      case "turn_event":
        r.bridge?.turnEvent(msg.turn, msg.event);
        return;
      case "turn_end":
        r.bridge?.turnEnd(msg.turn, msg.outcome);
        return;
    }
    dispatch({ type: "SERVER", conv, msg });
  }, [dispatch, isCurrent]);

  runRef.current = (fx: LiveEffect) => {
    const r = res.current;
    switch (fx.t) {
      case "connect": {
        const { conv } = fx;
        r.bridge = createTurnBridge({
          ask: (question: string, transport: TurnTransport, onEnd: (outcome: TurnOutcome) => void) => {
            void latest.current.send(question, { mode: "fast", transport, onEnd });
          },
          post,
          onRunning: (running) => dispatch({ type: "TURN_RUNNING", conv, running }),
          // The chat's Stop silences the conversation as the bar's Stop does.
          onCancel: () => dispatch({ type: "STOP" }),
        });
        const ac = new AbortController();
        r.ticket = ac;
        fetchLiveTicket(ac.signal)
          .then((ticket) => {
            if (!isCurrent(conv)) return;
            let ws: WebSocket;
            try {
              ws = new WebSocket(wsUrl(LIVE_SOCKET_PATH));
            } catch {
              dispatch({ type: "CONNECT_FAILED", conv });
              return;
            }
            ws.binaryType = "arraybuffer";
            res.current.socket = ws;
            ws.onopen = () => ws.send(startMessage(ticket));
            ws.onmessage = (ev: MessageEvent) => onSocketMessage(conv, ev.data);
            ws.onclose = (ev: CloseEvent) => {
              if (res.current.socket === ws) res.current.socket = null;
              dispatch({ type: "CLOSED", conv, code: ev.code, now: performance.now() });
            };
          })
          .catch(() => { if (!ac.signal.aborted) dispatch({ type: "CONNECT_FAILED", conv }); })
          .finally(() => { if (res.current.ticket === ac) res.current.ticket = null; });
        return;
      }
      case "timer": {
        const old = r.timers.get(fx.name);
        if (old) clearTimeout(old);
        const { conv } = fx;
        r.timers.set(fx.name, setTimeout(() => dispatch(
          fx.name === "connect" ? { type: "CONNECT_TIMEOUT", conv } : { type: "END_TIMEOUT", conv },
        ), fx.ms));
        return;
      }
      case "openMic": {
        const { conv } = fx;
        const ctx = r.ctx;
        if (!ctx) { dispatch({ type: "MIC_FAILED", conv, message: new WorkletError().message }); return; }
        r.player = createStreamPlayer(ctx, {
          leadMs: LIVE_LIMITS.PLAYBACK_LEAD_MS,
          onPlaying: () => dispatch({ type: "PLAYING", conv }),
          onIdle: (reply) => {
            post(playbackIdleMessage(reply));
            dispatch({ type: "PLAYBACK_IDLE", conv });
          },
        });
        openMic(ctx, {
          isCurrent: () => wantsMic(stateRef.current, conv),
          onTrackEnded: () => { if (isCurrent(conv)) dispatch({ type: "END", reason: "track" }); },
          onFrame: (frame) => {
            const cur = res.current;
            const s = stateRef.current;
            if (!isCurrent(conv) || !s.micReady) return;
            // Nothing is sent while the user types, after the pause's silence (in place of the
            // mic's own frames, so it leaves in real time); the piece that ends it is dropped.
            if (s.composerHasText) {
              cur.level = 0;
              if (cur.pauseSilence <= 0) { cur.chunker.reset(); return; }
              const quiet = new Float32Array(Math.min(frame.length, cur.pauseSilence));
              cur.pauseSilence -= quiet.length;
              for (const chunk of cur.chunker.push(quiet)) sendAudio(chunk);
              return;
            }
            cur.level = meterLevel(frame);
            for (const chunk of cur.chunker.push(frame)) sendAudio(chunk);
          },
        }).then((mic) => {
          // A conversation that ended (or began ending) while the graph was being built has
          // already released its audio: nothing would ever close this mic, so close it now.
          if (!wantsMic(stateRef.current, conv)) { mic.close(); return; }
          res.current.mic = mic;
          dispatch({ type: "MIC_READY", conv });
        }).catch((e) => {
          if (e instanceof StaleMic) return;
          dispatch({ type: "MIC_FAILED", conv, message: e instanceof WorkletError ? e.message : micError(e) });
        });
        return;
      }
      case "pauseAudio":
        r.pauseSilence = PAUSE_SILENCE_SAMPLES;
        return;
      case "flush": {
        const played = r.player?.stop() ?? [];
        if (played.length) post(playedMessage(played));
        return;
      }
      case "post":
        post(fx.frame === "stop" ? stopMessage() : endMessage());
        return;
      case "drop":
        r.player?.drop(fx.reply);
        return;
      case "closeTurns":
        r.bridge?.close(fx.how);
        r.bridge = null;
        return;
      case "release":
        handedOver.current = release(fx.handOver);
        return;
      case "closeSocket":
        closeSocket();
        return;
      case "fallback": {
        const ctx = handedOver.current;
        handedOver.current = null;
        latest.current.onFallback(ctx, fx.cause);
        return;
      }
      case "dropped":
        latest.current.onDropped(fx.msSinceReady);
        return;
    }
  };

  /** Start a conversation on a context the Talk tap unlocked. */
  const start = useCallback((ctx: AudioContext | null) => {
    if (stateRef.current.phase !== "idle") return;
    res.current = { ...freshResources(), ctx };
    if (ctx) {
      ctx.onstatechange = () => {
        if (res.current.ctx === ctx) setAudioPaused(ctxPaused(ctx));
      };
    }
    dispatch({ type: "TALK", composerHasText: stateRef.current.composerHasText });
  }, [dispatch]);

  /** Ask the browser to resume paused audio. Only works inside a tap. */
  const resumeAudio = useCallback(() => {
    const ctx = res.current.ctx;
    if (ctx && ctxPaused(ctx)) void ctx.resume().catch(() => { /* still paused; the note stays */ });
  }, []);

  const stop = useCallback(() => dispatch({ type: "STOP" }), [dispatch]);
  const end = useCallback(() => dispatch({ type: "END", reason: "user" }), [dispatch]);

  useEffect(() => { dispatch({ type: "COMPOSER", hasText: composerHasText }); }, [composerHasText, dispatch]);

  const view = liveView(stateRef.current);
  useConversationExits(view.active, rootRef, useCallback((reason: "user" | "hidden") => dispatch({ type: "END", reason }), [dispatch]));
  useLevelMeter(view.active, levelRef, useCallback(() => (stateRef.current.micReady ? res.current.level : 0), []));

  // Unmounting ends the conversation and frees everything it held, the socket included: the
  // server is told, and does not wait for the close.
  useEffect(() => () => {
    dispatch({ type: "END", reason: "unmount" });
    release(false);
    closeSocket();
  }, [dispatch, release, closeSocket]);

  return {
    /** What the chat shows of it. */
    view,
    /** The browser has paused the audio: show the note, and call resumeAudio in a tap. */
    audioPaused,
    resumeAudio,
    levelRef,
    start,
    stop,
    end,
  };
}
