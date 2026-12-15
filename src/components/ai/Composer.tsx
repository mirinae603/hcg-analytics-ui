"use client";
// The composer: ONE rounded box, as ChatGPT and Claude have it. Top to bottom: the voice
// conversation's row while one runs, the page the question will be read against, the text
// box, and a row of controls — Deep on the left; the dictation mic, Talk and the round
// Send / Stop button on the right. Under it, on the full page, a quiet "Enter to send" line.
//
// It holds no state of its own: AiChat keeps every value and passes it in, so the box can
// move between the centre of the empty page and the bottom without losing anything. AiChat
// also keeps the box in one place in the tree for the same reason (a remount would cut off
// a dictation and drop the focus on End).
import React from "react";
import { TbArrowUp, TbFilter, TbPlayerStopFilled, TbTelescope, TbX } from "react-icons/tb";
import type { AiPageContext } from "@/context/AiChatContext";
import type { useTalk } from "@/hooks/useTalk";
import MentionTextarea from "./MentionTextarea";
import VoiceButton from "./VoiceButton";
import TalkButton from "./TalkButton";
import ConversationBar from "./ConversationBar";
import { ctxLine, type ChatVariant } from "./chatLayout";
import { T } from "./theme";

export default function Composer({
  variant, input, setInput, onSubmit, busy, deep, setDeep, pageContext, onDismissPageContext, placeholder,
  voice, conversing, dictating, setDictating, onVoiceError, onStop, onHeard, composerRef, talkRef, barEndRef,
}: {
  variant: ChatVariant;
  input: string;
  setInput: (v: string) => void;
  onSubmit: () => void;
  /** An answer is being written: Send becomes Stop, and Enter holds the next question. */
  busy: boolean;
  deep: boolean;
  setDeep: (v: boolean) => void;
  pageContext: AiPageContext | null;
  onDismissPageContext: () => void;
  placeholder: string;
  /** The hands-free conversation, live or standard (useTalk). */
  voice: ReturnType<typeof useTalk>;
  conversing: boolean;
  dictating: boolean;
  setDictating: (v: boolean) => void;
  /** A dictation failure, for the error row above the box. */
  onVoiceError: (message: string) => void;
  /** Stop generating (and drop a held question). */
  onStop: () => void;
  /** The dictated words: added to what is typed, then the text box takes focus. */
  onHeard: (text: string) => void;
  /** On the box: the chat finds the text box inside it to focus it. */
  composerRef: React.RefObject<HTMLDivElement | null>;
  talkRef: React.RefObject<HTMLButtonElement | null>;
  barEndRef: React.RefObject<HTMLButtonElement | null>;
}) {
  return (
    <>
      <div ref={composerRef} className="ai-composer">
        {conversing ? (
          <ConversationBar view={voice.view} audioPaused={voice.audioPaused} levelRef={voice.levelRef}
            endRef={barEndRef} onStop={voice.stop} onEnd={voice.end} onResumeAudio={voice.resumeAudio} />
        ) : null}

        {/* The page the question will be read against, like an attached file. Removable: a
            question about everything should not be narrowed to the tab you happen to be on. */}
        {pageContext ? (
          <div className="flex px-2.5 pt-2 min-w-0">
            <span className="inline-flex items-center gap-1.5 h-7 max-w-full min-w-0 pl-2.5 pr-0.5 text-[12px] font-medium"
              title="Your question will be read in the context of this page. Remove it to ask about everything."
              style={{ border: `1px solid ${T.line}`, borderRadius: T.r, color: T.ink2, background: T.sunk }}>
              <TbFilter size={13} className="flex-shrink-0" aria-hidden="true" style={{ color: T.mut }} />
              <span className="truncate">{ctxLine(pageContext)}</span>
              {/* A 24px mark inside a 32px hit area. */}
              <button type="button" onClick={onDismissPageContext} aria-label="Remove page context"
                className="ai-ghost relative w-6 h-6 flex items-center justify-center flex-shrink-0 before:absolute before:-inset-1 before:content-['']"
                style={{ borderRadius: T.r, color: T.mut }}><TbX size={13} aria-hidden="true" /></button>
            </span>
          </div>
        ) : null}

        {/* Not disabled while an answer streams: the next question can be written meanwhile
            (it is held and sent when the answer finishes). */}
        <MentionTextarea value={input} onChange={setInput} onSubmit={onSubmit} placeholder={placeholder}
          variant={variant} ariaLabel="Ask the AI Analyst" />

        {/* Wraps rather than overflowing: the pop-up clips its contents, so at phone width a
            dictation in progress would cut Send off. The right-hand group wraps as one unit,
            so Send stays last. */}
        <div className="flex flex-wrap items-center gap-1.5 px-2 pb-2 pt-1">
          <button type="button" onClick={() => setDeep(!deep)} aria-pressed={deep}
            title={deep
              ? "Deep analysis is on: the question is decomposed, run as several parallel queries, re-derived independently and reviewed before answering. Slower and more thorough."
              : "Deep analysis: decompose the question, run several queries in parallel, re-derive the key figures independently, and review before answering. Slower, for questions where being right matters more than being quick."}
            className="ai-tool ai-c-ctl inline-flex items-center gap-1.5 h-8 px-2.5"
            style={deep
              ? { border: `1px solid ${T.dark}`, borderRadius: T.r, color: T.surface, background: T.dark }
              : { border: `1px solid ${T.lineStrong}`, borderRadius: T.r, color: T.ink2 }}>
            <TbTelescope size={14} aria-hidden="true" /> Deep
          </button>
          {/* Sized to its content, so it moves to a line of its own before it squeezes;
              there, it may still wrap inside itself rather than run past the box's edge
              (a dictation at 311px is wider than the whole row). */}
          <span className="ml-auto max-w-full flex flex-wrap justify-end items-center gap-1.5">
            {/* Dictation: the words heard join what is typed, for the user to check. Out of
                the way during a conversation, which has the mic. */}
            {!conversing ? <VoiceButton onError={onVoiceError} onActiveChange={setDictating} onText={onHeard} /> : null}
            {/* Talk: a hands-free conversation, answered aloud. Hidden while one runs; the
                row at the top of the box has its controls. */}
            {voice.available && !conversing ? (
              <TalkButton ref={talkRef} onTalk={voice.talk} busy={busy} dictating={dictating} />
            ) : null}
            {busy ? (
              <button type="button" onClick={onStop} title="Stop generating" aria-label="Stop generating"
                className="ai-send ai-c-send w-8 h-8 rounded-control flex items-center justify-center flex-shrink-0">
                <TbPlayerStopFilled size={12} aria-hidden="true" />
              </button>
            ) : (
              <button type="button" onClick={onSubmit} disabled={!input.trim()} aria-label="Send" title="Send"
                className="ai-send ai-c-send w-8 h-8 rounded-control flex items-center justify-center flex-shrink-0">
                <TbArrowUp size={17} aria-hidden="true" />
              </button>
            )}
          </span>
        </div>
      </div>

      {/* The keys, on the full page only and only where there is a keyboard (a hover
          pointer); the line keeps its height so the box does not jump as you type. */}
      {variant === "page" ? (
        <div className="h-[18px] mt-1.5 text-center text-[12px] leading-[18px]" style={{ color: T.mut }}>
          {input.trim() ? (
            <span className="hidden [@media(hover:hover)]:inline ai-fade">
              <kbd className="ai-kbd">Enter</kbd> {busy ? "to send next" : "to send"} · <kbd className="ai-kbd">Shift+Enter</kbd> for a new line
            </span>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
