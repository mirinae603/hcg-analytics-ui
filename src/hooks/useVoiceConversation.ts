"use client";
// The hands-free conversation in the AI chat, wired to the browser. The rules live in
// src/utils/voice/conversation.ts (a pure state machine); this hook owns what they act on
// (the mic, the detector, the player, timers, the server calls) and carries out the
// effects each transition returns, in order, as it happens.
//
// Not useReducer: a reducer's effects would run after render, outside the Talk tap, and
// Safari only lets audio start inside the tap. talk() therefore creates and unlocks the
// AudioContext itself, before anything else, and every dispatch runs its effects at once.
//
// One conversation per page. It ends on End, Esc in the chat, the tab being hidden or closed, the
// chat switching to another conversation, the mic going away, or the chat unmounting
// (the floater closing or switching to History). It carries on across in-app navigation
// while its chat stays open.
//
// The browser can pause the conversation's audio after it started (iOS Safari when the mic
// opens, a phone call, another app taking the sound). Nothing is heard or played while it
// is paused, so the hook watches for it, says so in the bar, and resumes on the next tap
// inside the bar; resuming needs a tap, so it cannot happen on its own.
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { useAiChat, type TurnEvent } from "@/context/AiChatContext";
import { ApiError } from "@/utils/api";
import { micError } from "@/components/ai/VoiceButton";
import {
  initialState, reduce, PHRASE_NAMES, VOICE_LIMITS,
  type ConvEvent, type ConvState, type Effect, type PhraseName,
} from "@/utils/voice/conversation";
import { chimeSamples } from "@/utils/voice/chime";
import { escEndsConversation } from "@/utils/voice/focus";
import { createVad, type Vad } from "@/utils/voice/vad";
import { encodeWav } from "@/utils/voice/wav";
import { openMic, StaleMic, WorkletError, type MicHandle } from "@/utils/voice/micCapture";
import { createPlayer, type Player } from "@/utils/voice/player";
import { canConverse, conversationStatus, fetchPhrase, fetchSpeech, transcribeClip } from "@/utils/voice/voiceApi";

/** Who holds the page's one conversation. */
let owner: symbol | null = null;

type Resources = {
  ctx: AudioContext | null;
  mic: MicHandle | null;
  vad: Vad | null;
  player: Player | null;
  phrases: Map<PhraseName, AudioBuffer>;
  /** The chime, made for this conversation's AudioContext when Talk is tapped. */
  chime: AudioBuffer | null;
  transcribe: AbortController | null;
  speak: AbortController | null;
  timers: Map<"conversation" | "noSpeech", ReturnType<typeof setTimeout>>;
  level: number;
};

const freshResources = (): Resources => ({
  ctx: null, mic: null, vad: null, player: null, phrases: new Map(), chime: null,
  transcribe: null, speak: null, timers: new Map(), level: 0,
});

/** Whether the browser has paused the conversation's audio ("suspended", or iOS's
 *  "interrupted"); a closed context belongs to a conversation that has ended. */
const ctxPaused = (ctx: AudioContext | null) => !!ctx && ctx.state !== "running" && ctx.state !== "closed";

/** An abort that fires after `ms` as well, for a request that must not hang. */
function withTimeout(ms: number): { ac: AbortController; clear: () => void } {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort("timeout"), ms);
  return { ac, clear: () => clearTimeout(t) };
}

export function useVoiceConversation({ composerHasText, dictating, rootRef }: {
  /** The composer holds text: listening pauses while the user types. */
  composerHasText: boolean;
  /** The dictation mic is in use: Talk waits for it. */
  dictating: boolean;
  /** The chat's root element: Esc ends the conversation only when focus is in there, or
   *  focus is lost and the last click or tap was in there. */
  rootRef: RefObject<HTMLElement | null>;
}) {
  const { send, busy, stop: stopChat, activeId } = useAiChat();
  const [available, setAvailable] = useState(false);
  const [speechOn, setSpeechOn] = useState(false);
  /** The browser has paused the conversation's audio; a tap in the bar resumes it. */
  const [audioPaused, setAudioPaused] = useState(false);
  const [, setTick] = useState(0);
  const stateRef = useRef<ConvState>(initialState());
  const res = useRef<Resources>(freshResources());
  /** The meter element; its `--lvl` (0..1) is set once per animation frame. */
  const levelRef = useRef<HTMLElement | null>(null);
  const me = useRef(Symbol("conversation"));

  // The latest of everything the effects read, so the dispatcher itself never changes.
  const live = useRef({ send, stopChat, busy, activeId, composerHasText, dictating, speechOn });
  live.current = { send, stopChat, busy, activeId, composerHasText, dictating, speechOn };

  useEffect(() => {
    if (!canConverse()) return;
    let dead = false;
    conversationStatus().then((s) => {
      if (dead) return;
      setAvailable(s.voice && s.supported);
      setSpeechOn(s.speech);
    });
    return () => { dead = true; };
  }, []);

  const queue = useRef<ConvEvent[]>([]);
  const running = useRef(false);
  const runRef = useRef<(fx: Effect) => void>(() => {});

  /** Run one event through the state machine, then its effects. An effect that dispatches
   *  (a phrase with nothing to play) is queued behind the current one, never nested. */
  const dispatch = useCallback((e: ConvEvent) => {
    queue.current.push(e);
    if (running.current) return;
    running.current = true;
    try {
      while (queue.current.length) {
        const ev = queue.current.shift() as ConvEvent;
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

  const release = useCallback(() => {
    const r = res.current;
    r.timers.forEach((t) => clearTimeout(t));
    r.transcribe?.abort("ended");
    r.speak?.abort("ended");
    r.player?.stop();
    r.mic?.close();
    if (r.ctx) {
      r.ctx.onstatechange = null;
      if (r.ctx.state !== "closed") void r.ctx.close().catch(() => { /* already closing */ });
    }
    res.current = freshResources();
    setAudioPaused(false);
    if (owner === me.current) owner = null;
  }, []);

  /** Ask the browser to resume paused audio. Only works inside a tap; the context's
   *  statechange reports whether it did. */
  const resumeAudio = useCallback(() => {
    const ctx = res.current.ctx;
    if (ctx && ctxPaused(ctx)) void ctx.resume().catch(() => { /* still paused; the note stays */ });
  }, []);

  runRef.current = (fx: Effect) => {
    const r = res.current;
    switch (fx.t) {
      case "openMic": {
        const ctx = r.ctx;
        if (!ctx) { dispatch({ type: "MIC_FAILED", conv: fx.conv, message: new WorkletError().message }); return; }
        openMic(ctx, {
          isCurrent: () => isCurrent(fx.conv),
          onTrackEnded: () => { if (isCurrent(fx.conv)) dispatch({ type: "END", reason: "track" }); },
          onFrame: (frame) => {
            const vad = res.current.vad;
            if (!vad || !isCurrent(fx.conv)) return;
            const out = vad.push(frame);
            res.current.level = out.level;
            if (out.event === "start") dispatch({ type: "VAD_START", now: performance.now() });
            else if (out.event === "misfire") dispatch({ type: "VAD_MISFIRE" });
            else if (out.event === "end" && out.clip) dispatch({ type: "VAD_END", frames: out.clip });
          },
        }).then((mic) => {
          // A conversation that ended while the graph was being built closes it at once.
          if (!isCurrent(fx.conv)) { mic.close(); return; }
          res.current.mic = mic;
          // Opening the mic can pause the audio (iOS Safari). Try to resume it; if that needs
          // a tap, the note in the bar asks for one.
          if (ctxPaused(ctx)) {
            setAudioPaused(true);
            resumeAudio();
          }
          dispatch({ type: "MIC_READY", conv: fx.conv });
        }).catch((e) => {
          if (e instanceof StaleMic) return;
          dispatch({ type: "MIC_FAILED", conv: fx.conv, message: e instanceof WorkletError ? e.message : micError(e) });
        });
        return;
      }
      case "prefetchPhrases":
        for (const name of PHRASE_NAMES) {
          fetchPhrase(name)
            .then((bytes) => {
              const ctx = res.current.ctx;
              if (!ctx || !isCurrent(fx.conv)) return;
              return ctx.decodeAudioData(bytes).then((buf) => {
                if (!isCurrent(fx.conv)) return;
                res.current.phrases.set(name, buf);
                dispatch({ type: "PHRASE_READY", conv: fx.conv, name });
              });
            })
            // A phrase that cannot be fetched is shown as text instead.
            .catch(() => {});
        }
        return;
      case "timer": {
        const old = r.timers.get(fx.name);
        if (old) clearTimeout(old);
        r.timers.set(fx.name, setTimeout(() => dispatch(
          fx.name === "conversation"
            ? { type: "CONVERSATION_TIMEOUT", conv: fx.conv }
            : { type: "NO_SPEECH_TIMEOUT", conv: fx.conv, audioPaused: ctxPaused(res.current.ctx) },
        ), fx.ms));
        return;
      }
      case "vad":
        r.vad?.[fx.op]();
        if (fx.op !== "resume" && fx.op !== "reset") r.level = 0;
        return;
      case "transcribe": {
        const { ac, clear } = withTimeout(VOICE_LIMITS.TRANSCRIBE_TIMEOUT_MS);
        r.transcribe = ac;
        const blob = new Blob([encodeWav(fx.frames)], { type: "audio/wav" });
        transcribeClip(blob, ac.signal)
          .then((text) => dispatch({ type: "TRANSCRIBED", conv: fx.conv, clip: fx.clip, text }))
          .catch((e) => {
            // 422: no words were heard; 400: too short to read. Neither is a failure.
            const empty = e instanceof ApiError && (e.status === 422 || e.status === 400);
            dispatch(empty
              ? { type: "EMPTY", conv: fx.conv, clip: fx.clip }
              : { type: "TRANSCRIBE_FAILED", conv: fx.conv, clip: fx.clip });
          })
          .finally(() => { clear(); if (res.current.transcribe === ac) res.current.transcribe = null; });
        return;
      }
      case "abortTranscribe":
        r.transcribe?.abort("stop");
        r.transcribe = null;
        return;
      case "send": {
        const { conv, turn } = fx;
        void live.current.send(fx.text, {
          source: "voice",
          mode: "fast",
          onEvent: (ev: TurnEvent, sid: string) => {
            if (ev.type === "user_message") dispatch({ type: "USER_MESSAGE", conv, turn, sid });
            else if (ev.type === "speech") {
              dispatch({
                type: "SPEECH", conv, turn,
                text: typeof ev.text === "string" ? ev.text : "",
                token: typeof ev.token === "string" ? ev.token : undefined,
                audio: ev.audio === true,
              });
            }
          },
          onEnd: (outcome) => dispatch({ type: "TURN_END", conv, turn, outcome }),
        });
        return;
      }
      case "stopChat":
        live.current.stopChat();
        return;
      case "phrase": {
        const buf = r.phrases.get(fx.name);
        const done = () => dispatch({ type: "PHRASE_DONE", conv: fx.conv, name: fx.name, now: performance.now() });
        if (!buf || !r.player) { queueMicrotask(done); return; }
        r.player.play(buf, fx.name).then(done, done);
        return;
      }
      case "chime": {
        const done = () => dispatch({ type: "PHRASE_DONE", conv: fx.conv, name: "chime", now: performance.now() });
        // Paused audio would hold the chime until the player's watchdog, and a held question
        // with it; without a sound the question still goes at once.
        if (!r.chime || !r.player || ctxPaused(r.ctx)) { queueMicrotask(done); return; }
        r.player.play(r.chime, "chime").then(done, done);
        return;
      }
      case "speak": {
        const { conv, turn } = fx;
        const { ac, clear } = withTimeout(VOICE_LIMITS.SPEAK_TIMEOUT_MS);
        r.speak = ac;
        const now = () => performance.now();
        fetchSpeech(fx.token, ac.signal)
          .then((bytes) => {
            clear();
            const cur = stateRef.current;
            // Stopped, ended or moved on while the audio was on its way: never start it.
            if (ac.signal.aborted || cur.conv !== conv || cur.turn !== turn || cur.phase !== "speaking") return;
            // The bar says "Thinking…" until the reply can be heard, which is when it starts
            // playing (after the chime, if that is still on, and once a context the browser
            // paused runs again), not when its bytes arrive.
            return res.current.player?.play(bytes, "answer", () => dispatch({ type: "AUDIO_STARTED", conv, turn }));
          })
          .then(() => dispatch({ type: "AUDIO_DONE", conv, turn, now: now() }))
          // Not set up, expired, a network failure or audio that will not decode: the
          // reply is on screen as the caption, and the conversation carries on.
          .catch(() => dispatch({ type: "AUDIO_FAILED", conv, turn, now: now() }))
          .finally(() => { clear(); if (res.current.speak === ac) res.current.speak = null; });
        return;
      }
      case "stopAudio":
        r.speak?.abort("stop");
        r.speak = null;
        r.player?.stop();
        return;
      case "release":
        release();
        return;
    }
  };

  /** Start a conversation. Must run inside the tap: it unlocks audio for the page. */
  const talk = useCallback(() => {
    // Talk is offered only when the chat is free and the dictation mic is not in use.
    if (stateRef.current.phase !== "idle" || live.current.busy || live.current.dictating) return;
    if (owner && owner !== me.current) return;
    let ctx: AudioContext | null = null;
    let chime: AudioBuffer | null = null;
    try {
      // No sampleRate: Firefox refuses to connect a mic to a context at another rate.
      ctx = new AudioContext();
      const own = ctx;
      own.onstatechange = () => {
        if (res.current.ctx === own) setAudioPaused(ctxPaused(own));
      };
      // Refused only when the browser wants another tap; the statechange watch above shows
      // the note that asks for it.
      void own.resume().catch(() => { /* reported by onstatechange */ });
      // One silent frame, played inside the tap, keeps Safari from muting the replies later.
      const blank = ctx.createBufferSource();
      blank.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
      blank.connect(ctx.destination);
      blank.start();
    } catch {
      ctx = null;
    }
    if (ctx) {
      // Made now, at the context's own rate, so it plays the instant a question is heard. A
      // chime that cannot be made is skipped; the conversation works without it.
      try {
        const samples = chimeSamples(ctx.sampleRate);
        chime = ctx.createBuffer(1, samples.length, ctx.sampleRate);
        chime.copyToChannel(samples, 0);
      } catch {
        chime = null;
      }
    }
    owner = me.current;
    res.current = { ...freshResources(), ctx, chime, vad: createVad(), player: ctx ? createPlayer(ctx) : null };
    const l = live.current;
    dispatch({ type: "TALK", speechOn: l.speechOn, activeId: l.activeId, busy: l.busy, composerHasText: l.composerHasText });
  }, [dispatch]);

  const stop = useCallback(() => dispatch({ type: "STOP", now: performance.now() }), [dispatch]);
  const end = useCallback(() => dispatch({ type: "END", reason: "user" }), [dispatch]);

  // The chat's state, as events.
  useEffect(() => { dispatch({ type: "BUSY", busy }); }, [busy, dispatch]);
  useEffect(() => { dispatch({ type: "COMPOSER", hasText: composerHasText }); }, [composerHasText, dispatch]);
  useEffect(() => { dispatch({ type: "ACTIVE_ID", id: activeId }); }, [activeId, dispatch]);

  const active = stateRef.current.phase !== "idle";

  // Esc in the chat ends (unless something there, such as the @ menu, used it first); Esc
  // elsewhere on the page closes what it is meant for and leaves the conversation running.
  // With focus on the page body, where a click on a chart slice or a table row leaves it,
  // the last click or tap decides; the conversation was started from Talk, in the chat. A
  // hidden or closed tab ends too, which frees the mic.
  useEffect(() => {
    if (!active) return;
    let lastPressInChat = true;
    // Capture phase, so it is noted before the click opens or removes anything.
    const onPress = (e: PointerEvent) => { lastPressInChat = !!rootRef.current?.contains(e.target as Node | null); };
    const onKey = (e: KeyboardEvent) => {
      if (escEndsConversation(e, document.activeElement, rootRef.current, document.body, lastPressInChat)) {
        dispatch({ type: "END", reason: "user" });
      }
    };
    const onHide = () => dispatch({ type: "END", reason: "hidden" });
    const onVisibility = () => { if (document.visibilityState === "hidden") onHide(); };
    window.addEventListener("pointerdown", onPress, true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("pagehide", onHide);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pointerdown", onPress, true);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pagehide", onHide);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [active, dispatch, rootRef]);

  // The level meter, written straight to the element once a frame rather than through
  // React state, which would re-render the whole chat fifty times a second.
  useEffect(() => {
    if (!active) return;
    let raf = 0;
    const paint = () => {
      const phase = stateRef.current.phase;
      const lvl = phase === "listening" || phase === "capturing" ? res.current.level : 0;
      levelRef.current?.style.setProperty("--lvl", lvl.toFixed(3));
      raf = requestAnimationFrame(paint);
    };
    raf = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(raf);
  }, [active]);

  // Unmounting ends the conversation and frees everything it held.
  useEffect(() => () => {
    dispatch({ type: "END", reason: "unmount" });
    release();
  }, [dispatch, release]);

  return {
    /** Talk can be offered: voice and conversations are set up and this browser can record. */
    available,
    /** Replies are spoken (otherwise shown as a caption). */
    speechOn,
    /** The browser has paused the audio: show the note, and call resumeAudio in a tap. */
    audioPaused,
    resumeAudio,
    state: stateRef.current,
    levelRef,
    talk,
    stop,
    end,
  };
}
