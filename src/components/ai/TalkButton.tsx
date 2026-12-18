"use client";
// "Talk": starts a hands-free conversation with the assistant (useVoiceConversation). It
// sits beside the dictation mic, which stays as it is: the mic types a question for you to
// check, Talk asks it straight away and answers aloud.
//
// Shown only when the server has voice and conversations set up and this browser can
// record; hidden while a conversation runs (the row at the top of the composer takes over).
// Icon-only on a phone, where the composer's row has no room for the word. 32px high, like
// every control in the composer's row.
import React from "react";
import { TbWaveSine } from "react-icons/tb";
import { T } from "./theme";

export default function TalkButton({ ref, onTalk, busy, dictating }: {
  /** The chat puts the keyboard back here when a conversation ends. */
  ref?: React.Ref<HTMLButtonElement>;
  onTalk: () => void;
  /** An answer is being written: a conversation starts once it is done. */
  busy: boolean;
  /** The dictation mic is recording or turning a clip into text. */
  dictating: boolean;
}) {
  const why = busy ? "Wait for this answer to finish" : dictating ? "Finish dictating first" : null;
  return (
    <button ref={ref} type="button" onClick={onTalk} disabled={!!why}
      title={why ?? "Talk with the assistant hands-free. It listens, answers aloud, and listens again."}
      aria-label={why ? `Talk hands-free (${why.toLowerCase()})` : "Talk with the assistant hands-free"}
      className="ai-tool ai-c-ctl inline-flex items-center justify-center gap-1.5 h-8 w-8 sm:w-auto sm:px-2.5 flex-shrink-0 disabled:opacity-50"
      style={{ border: `1px solid ${T.lineStrong}`, borderRadius: T.r, color: T.ink2, background: T.surface }}>
      <TbWaveSine size={14} aria-hidden="true" /><span className="hidden sm:inline">Talk</span>
    </button>
  );
}
