"use client";
// Talk in the AI chat: which hands-free conversation a tap starts. The live one
// (useLiveConversation: Azure Voice Live over a WebSocket, full duplex, interruptible) when
// the server has it set up (/ai/status `live`) and it has not proved unusable on this page
// visit; otherwise the standard one (useVoiceConversation: listen, transcribe and speak over
// HTTPS). The standard one is also the automatic fallback: when the live one cannot connect
// (not set up after all, a hospital proxy that blocks WebSockets, a timeout), the standard
// one starts at once on the AudioContext the tap unlocked, with a note saying why. A live
// connection that keeps dropping (twice in a visit, or once soon after it opened) makes the
// fallback stick for the rest of the visit (liveConversation.ts afterFailure, afterDrop).
//
// The chat reads only `view` (conversationView.ts), whichever mode is running.
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { useAiChat } from "@/context/AiChatContext";
import { useVoiceConversation } from "@/hooks/useVoiceConversation";
import { useLiveConversation } from "@/hooks/useLiveConversation";
import { unlockAudio } from "@/utils/voice/audioUnlock";
import type { ConversationView } from "@/utils/voice/conversationView";
import { afterDrop, afterFailure, HEALTHY, type LiveFailure, type LiveHealth } from "@/utils/voice/liveConversation";
import { canConverse, conversationStatus } from "@/utils/voice/voiceApi";
import type { Notice } from "@/utils/voice/conversation";

/** Who holds the page's one conversation, of either kind. */
let owner: symbol | null = null;
/** Whether live voice still works on this page visit. */
let health: LiveHealth = HEALTHY;

export const TALK_NOTES = {
  /** Under the bar's status while the standard mode stands in for the live one. */
  fallback: "Live voice couldn't connect here, so this conversation uses the standard voice mode.",
};
/** Live voice failed and the standard mode is not set up to take over. */
const LIVE_UNREACHABLE: Notice = { kind: "error", text: "Live voice couldn't connect. Please type your question." };

export function useTalk({ composerHasText, dictating, rootRef }: {
  composerHasText: boolean;
  dictating: boolean;
  rootRef: RefObject<HTMLElement | null>;
}) {
  const { busy } = useAiChat();
  const voice = useVoiceConversation({ composerHasText, dictating, rootRef });
  const voiceRef = useRef(voice);
  voiceRef.current = voice;
  const [liveOn, setLiveOn] = useState(false);
  /** The kind of the latest conversation, whose view the chat shows. */
  const [mode, setMode] = useState<"live" | "standard">("standard");
  const [note, setNote] = useState("");
  /** Why the latest Talk did not start any conversation. */
  const [talkNotice, setTalkNotice] = useState<Notice>(null);
  const me = useRef(Symbol("talk"));

  useEffect(() => {
    if (!canConverse()) return;
    let dead = false;
    conversationStatus().then((s) => { if (!dead) setLiveOn(s.live); });
    return () => { dead = true; };
  }, []);

  const onFallback = useCallback((ctx: AudioContext | null, cause: LiveFailure) => {
    health = afterFailure(health, cause);
    setMode("standard");
    const v = voiceRef.current;
    if (v.available && v.talk(ctx)) { setNote(TALK_NOTES.fallback); return; }
    if (ctx && ctx.state !== "closed") void ctx.close().catch(() => { /* already closing */ });
    setTalkNotice(LIVE_UNREACHABLE);
  }, []);
  const onDropped = useCallback((msSinceReady: number) => { health = afterDrop(health, msSinceReady); }, []);

  const live = useLiveConversation({ composerHasText, rootRef, onFallback, onDropped });
  const startLive = live.start;
  const active = live.view.active || voice.view.active;
  /** Talk is refused while a conversation runs, an answer is being written, or the
   *  dictation mic is in use (TalkButton is disabled then too). */
  const refuse = useRef(false);
  refuse.current = active || busy || dictating;

  // The page's conversation is free again once this chat's has ended.
  useEffect(() => { if (!active && owner === me.current) owner = null; }, [active]);
  useEffect(() => () => { if (owner === me.current) owner = null; }, []);

  /** Start a conversation. Must run inside the tap: it unlocks audio for the page. */
  const talk = useCallback(() => {
    if (refuse.current || (owner && owner !== me.current)) return;
    setNote("");
    setTalkNotice(null);
    if (liveOn && !health.broken) {
      owner = me.current;
      setMode("live");
      startLive(unlockAudio());
      return;
    }
    if (voiceRef.current.talk()) {
      owner = me.current;
      setMode("standard");
    }
  }, [liveOn, startLive]);

  const current = mode === "live" ? live : voice;
  const base = current.view;
  const view: ConversationView = { ...base, note: base.active ? note : "", notice: talkNotice ?? base.notice };

  return {
    /** Talk can be offered: either kind of conversation is set up and this browser can record. */
    available: voice.available || liveOn,
    view,
    /** The browser has paused the audio: show the note, and call resumeAudio in a tap. */
    audioPaused: current.audioPaused,
    resumeAudio: current.resumeAudio,
    levelRef: current.levelRef,
    talk,
    stop: current.stop,
    end: current.end,
  };
}
