"use client";
// What every hands-free conversation in the AI chat does while it runs, whichever kind it is
// (useVoiceConversation over HTTPS, useLiveConversation over a WebSocket): it ends on Esc in
// the chat or when the page is hidden or closed, and its level meter is painted once a frame.
import { useEffect, type RefObject } from "react";
import { escEndsConversation } from "@/utils/voice/focus";

/** Esc in the chat ends (unless something there, such as the @ menu, used it first); Esc
 *  elsewhere on the page closes what it is meant for and leaves the conversation running.
 *  With focus on the page body, where a click on a chart slice or a table row leaves it, the
 *  last click or tap decides; the conversation was started from Talk, in the chat. A hidden
 *  or closed tab ends too, which frees the mic. */
export function useConversationExits(active: boolean, rootRef: RefObject<HTMLElement | null>, onExit: (reason: "user" | "hidden") => void) {
  useEffect(() => {
    if (!active) return;
    let lastPressInChat = true;
    // Capture phase, so it is noted before the click opens or removes anything.
    const onPress = (e: PointerEvent) => { lastPressInChat = !!rootRef.current?.contains(e.target as Node | null); };
    const onKey = (e: KeyboardEvent) => {
      if (escEndsConversation(e, document.activeElement, rootRef.current, document.body, lastPressInChat)) onExit("user");
    };
    const onHide = () => onExit("hidden");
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
  }, [active, onExit, rootRef]);
}

/** The level meter, written straight to the element once a frame rather than through React
 *  state, which would re-render the whole chat fifty times a second. `read` gives the level
 *  (0..1) to show now. */
export function useLevelMeter(active: boolean, levelRef: RefObject<HTMLElement | null>, read: () => number) {
  useEffect(() => {
    if (!active) return;
    let raf = 0;
    const paint = () => {
      levelRef.current?.style.setProperty("--lvl", read().toFixed(3));
      raf = requestAnimationFrame(paint);
    };
    raf = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(raf);
  }, [active, levelRef, read]);
}
