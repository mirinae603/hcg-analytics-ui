"use client";
// The row at the top of the composer box while a hands-free conversation runs: what the
// assistant is doing (with the chat's shimmer while it thinks, which during the
// conversation's own turn stands in for the chat's thinking line), a level meter while it
// listens, the last thing it said, a question held for later, and Stop / End. A screen
// reader hears the status from the chat's own live region (AiChat), which is on the page
// before the bar appears, so even "Starting the microphone…" is read; nothing here is
// live, so the buttons are not read over again.
//
// Stop is only there while there is something to stop, so pressing it usually removes it.
// The keyboard then moves to End rather than falling to the top of the page.
//
// When the browser pauses the sound, a note asks for a tap; every button in the bar
// resumes it, because the browser only allows that inside a tap.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { TbPlayerStopFilled, TbX } from "react-icons/tb";
import {
  canStop as stopOffered, pausedForTyping, phaseLabel, shownCaption, shownPhase, type ConvState, type Notice,
} from "@/utils/voice/conversation";
import { focusLost } from "@/utils/voice/focus";
import { T } from "./theme";

/** How tall each meter bar grows with the level, so the meter reads as a voice, not a bar. */
const METER = [0.55, 1, 0.75, 0.45];

/** How long an info notice ("Conversation ended.") stays. */
const NOTICE_MS = 6000;

export default function ConversationBar({ state, speechOn, audioPaused, levelRef, endRef, onStop, onEnd, onResumeAudio }: {
  state: ConvState;
  speechOn: boolean;
  /** The browser has paused the conversation's sound: nothing is heard or played. */
  audioPaused: boolean;
  /** The meter; the conversation sets its `--lvl` (0..1) every frame. */
  levelRef: React.RefObject<HTMLElement | null>;
  /** The End button, which the chat focuses when the conversation starts. */
  endRef: React.RefObject<HTMLButtonElement | null>;
  onStop: () => void;
  onEnd: () => void;
  /** Resumes paused sound; must be called inside a tap. */
  onResumeAudio: () => void;
}) {
  const { phase, pending } = state;
  // While a reply's voice is still being made it reads as thinking, with no words yet.
  const shown = shownPhase(state);
  const caption = shownCaption(state);
  const canStop = stopOffered(state);

  // Whether Stop held the keyboard as it was taken off the page. A ref's cleanup runs while
  // the button is still in the page, before it is removed, so this is read in time.
  const stopHadFocus = useRef(false);
  const stopRef = useCallback((el: HTMLButtonElement | null) => {
    if (!el) return;
    return () => { stopHadFocus.current = document.activeElement === el; };
  }, []);
  useEffect(() => {
    if (canStop || !stopHadFocus.current) return;
    stopHadFocus.current = false;
    if (focusLost(document.activeElement, document.body)) endRef.current?.focus({ preventScroll: true });
  }, [canStop, endRef]);

  if (phase === "idle") return null;
  const typing = pausedForTyping(state);
  const label = phaseLabel(state);
  const hearing = (phase === "listening" || phase === "capturing") && !typing;
  const offNote = "Spoken replies are off on this server, so the reply is shown here.";
  const line = caption || (speechOn ? "" : offNote);
  const tap = (fn: () => void) => () => { onResumeAudio(); fn(); };

  return (
    <div className="ai-pop px-3 py-2 min-h-[44px] flex items-center gap-2"
         style={{ background: T.sunk, borderBottom: `1px solid ${T.hair}`, borderRadius: `${T.r4 - 1}px ${T.r4 - 1}px 0 0` }}>
      {hearing ? (
        <span ref={levelRef as React.RefObject<HTMLSpanElement>} aria-hidden="true"
              className="flex items-center gap-[2px] h-[18px] w-[18px] flex-shrink-0" style={{ ["--lvl" as string]: 0 }}>
          {METER.map((k, i) => (
            <span key={i} className="w-[3px] rounded-full"
                  style={{ background: phase === "capturing" ? T.bad : T.dark, height: `calc(4px + var(--lvl) * ${Math.round(14 * k)}px)`, transition: "height 80ms linear" }} />
          ))}
        </span>
      ) : (
        <span aria-hidden="true" className="ai-pulse w-2 h-2 mx-[5px] rounded-full flex-shrink-0"
              style={{ background: shown === "speaking" ? T.good : T.dark }} />
      )}

      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2 min-w-0">
          {/* While the answer is worked out the label shimmers, as the chat's own thinking
              line does; the shimmer gives it its colour. */}
          <span className={`text-[12.5px] font-medium truncate${shown === "thinking" ? " ai-shimmer" : ""}`}
                style={shown === "thinking" ? undefined : { color: T.ink }}>{label}</span>
          <span className="text-[10.5px] flex-shrink-0 hidden sm:inline" style={{ color: T.mut }}
                title="A spoken conversation always asks quick questions, not deep analysis.">Quick answers only</span>
        </div>
        {audioPaused ? (
          <button type="button" onClick={onResumeAudio}
            className="ai-link block max-w-full text-left text-[11.5px] font-medium truncate" style={{ color: T.bad }}
            title="The browser paused the sound, so nothing is heard or played. Tap to resume it.">
            Sound paused by the browser · tap to resume
          </button>
        ) : null}
        {line ? (
          <div className="text-[11.5px] truncate" style={{ color: T.mut }} title={line}>{line}</div>
        ) : null}
        {pending ? (
          <div className="text-[11.5px] truncate" style={{ color: T.mut }} title={pending}>
            Next: {pending} <span style={{ color: T.mut }}>· asks when this answer finishes</span>
          </div>
        ) : null}
      </div>

      {canStop ? (
        <button ref={stopRef} type="button" onClick={tap(onStop)} title="Stop this step, then keep listening" aria-label="Stop"
          className="ai-tool inline-flex items-center gap-1 h-[28px] px-2.5 text-[12px] font-medium flex-shrink-0"
          style={{ border: `1px solid ${T.line}`, borderRadius: 999, color: T.ink2, background: T.surface }}>
          <TbPlayerStopFilled size={10} /> Stop
        </button>
      ) : null}
      <button ref={endRef} type="button" onClick={tap(onEnd)} title="End the conversation (Esc)" aria-label="End the conversation"
        className="ai-send inline-flex items-center gap-1 h-[28px] px-2.5 text-[12px] font-medium flex-shrink-0"
        style={{ borderRadius: 999, color: "#fff", background: T.dark }}>
        <TbX size={12} /> End
      </button>
    </div>
  );
}

/** A conversation's closing info line ("Conversation ended after two minutes of quiet."),
 *  shown for a few seconds where the bar was. Errors go to the composer's error row. Not a
 *  live region: the chat's own one already reads it out. */
export function ConversationNotice({ notice }: { notice: Notice }) {
  const [shown, setShown] = useState<Notice>(null);
  useEffect(() => {
    if (!notice || notice.kind !== "info") { setShown(null); return; }
    setShown(notice);
    const t = setTimeout(() => setShown(null), NOTICE_MS);
    return () => clearTimeout(t);
  }, [notice]);
  if (!shown) return null;
  return (
    <div className="ai-pop flex items-center gap-2 mb-2 px-1 text-[12px] min-w-0" style={{ color: T.mut }}>
      <span className="truncate">{shown.text}</span>
    </div>
  );
}
