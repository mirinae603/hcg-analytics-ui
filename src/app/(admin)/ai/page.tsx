"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import GlobalStyle from "@/components/ai/GlobalStyle";
import { bindFocusTrap, TABBABLE } from "@/components/ai/chatLayout";

const AiChat = dynamic(() => import("@/components/ai/AiChat"), { ssr: false });
const AiSessions = dynamic(() => import("@/components/ai/AiSessions"), { ssr: false });

// A two-pane shell, as ChatGPT and Claude have it: the conversations in a clean left
// sidebar (New chat at its top), and the chat beside it.
//
// The old full-width header spent 72px of permanent vertical space on the product's name
// and a sentence describing it — read once on the first visit, then chrome forever.
// Identity now lives at the top of the sidebar, and the chat carries a slim contextual bar
// instead: which conversation you are in, and what you can do to it.
/** The admin header is sticky, not fixed, so the page below it gets the remaining height.
 *  Measured, not guessed: it renders at 77px, and the 64px this used to subtract left the
 *  page 13px too tall — enough to put a scrollbar on <body>, which in turn made the
 *  `100vw` width above overflow by the scrollbar's own width. */
const HEADER_H = 77;

/** The controls Tab can reach inside `root`, in order. One the layout hides (no boxes, as
 *  under display: none) is left out, as the browser's own Tab skips it. */
function tabbables(root: HTMLElement | null): HTMLElement[] {
  if (!root) return [];
  return Array.from(root.querySelectorAll<HTMLElement>(TABBABLE)).filter((el) => el.getClientRects().length > 0);
}

export default function AiAnalystPage() {
  const [drawer, setDrawer] = useState(false);
  /** What had the keyboard when the drawer opened (the header's menu button), to give it back. */
  const openerRef = useRef<HTMLElement | null>(null);
  /** The drawer's panel, whose controls hold the keyboard while it is open. */
  const panelRef = useRef<HTMLDivElement>(null);

  const openDrawer = useCallback(() => {
    openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setDrawer(true);
  }, []);
  // Every way out — the backdrop, Esc, the sidebar's close button, picking a conversation,
  // New chat — closes here and puts the keyboard back where it was, if that is still on the page.
  const closeDrawer = useCallback(() => {
    setDrawer(false);
    const to = openerRef.current;
    openerRef.current = null;
    if (to && to.isConnected) requestAnimationFrame(() => to.focus({ preventScroll: true }));
  }, []);

  // A modal drawer keeps the keyboard: Tab goes round its controls and never reaches the
  // chat behind it. From md up the layout hides it (the rail takes its place), and a panel
  // with nothing visible to focus lets the keyboard go.
  useEffect(() => {
    if (!drawer) return;
    return bindFocusTrap(window, {
      items: () => tabbables(panelRef.current),
      active: () => document.activeElement,
      focus: (el) => el.focus({ preventScroll: true }),
    });
  }, [drawer]);

  return (
    <div className="ai-page flex relative" style={{ background: "#FFFFFF" }}>
      {/* The admin shell wraps every route in `p-6 mx-auto max-w-screen-2xl`. Past ~1624px
          of viewport that max-width binds and the wrapper starts centring, which opens a
          band of empty page between the fixed icon rail and this one — two sidebars with a
          gutter down the middle, which is what it looked like.
          `-24px` cancels the wrapper's padding (what the old `-m-6` did); the `max()` term
          cancels the centring offset, and is exactly 0 until the max-width actually binds,
          so narrow screens are untouched. Guarded to lg because below it the shell drops
          its 88px icon-rail offset entirely. */}
      <GlobalStyle rules={`
        /* dvh, with vh as the fallback: on a phone 100vh includes the URL bar, which put
           the composer underneath it */
        .ai-page { height: calc(100vh - ${HEADER_H}px); height: calc(100dvh - ${HEADER_H}px); margin: -16px; }
        @media (min-width: 768px) { .ai-page { margin: -24px; } }
        @media (min-width: 1024px) {
          .ai-page {
            width: calc(100vw - 88px);
            margin-left: calc(-24px - max(0px, (100vw - 1624px) / 2));
            margin-right: 0;
          }
        }
      `} />
      <aside className="hidden md:flex flex-col w-[260px] flex-shrink-0">
        <AiSessions variant="rail" />
      </aside>

      {/* Below md the sidebar is hidden; the same list opens as a drawer from the header's
          menu button. Tab stays inside it while it is open. Esc closes it (and is marked
          used, so it does not also end a voice conversation running in the chat behind it),
          unless the key already closed something inside it: a conversation's menu, or a
          rename. */}
      {drawer && (
        <div className="md:hidden absolute inset-0 z-40 flex" role="dialog" aria-modal="true" aria-label="Conversations"
             onKeyDown={(e) => { if (e.key === "Escape" && !e.defaultPrevented) { e.preventDefault(); closeDrawer(); } }}>
          <div className="absolute inset-0" style={{ background: "rgba(37,34,32,.34)" }} onClick={closeDrawer} />
          <div ref={panelRef} className="relative w-[280px] max-w-[84vw] h-full flex flex-col ai-drawer">
            <AiSessions variant="rail" autoFocusNewChat onPick={closeDrawer} />
          </div>
          <GlobalStyle rules={`
            @keyframes aiDrawerIn { from { transform: translateX(-100%); } to { transform: none; } }
            .ai-drawer { animation: aiDrawerIn .22s cubic-bezier(.22,1,.36,1) both; }
            @media (prefers-reduced-motion: reduce) { .ai-drawer { animation: none !important; } }
          `} />
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <AiChat variant="page" onOpenSessions={openDrawer} sessionsOpen={drawer} />
      </div>
    </div>
  );
}
