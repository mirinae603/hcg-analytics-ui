"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import GlobalStyle from "@/components/ai/GlobalStyle";
import { bindFocusTrap, TABBABLE } from "@/components/ai/chatLayout";
import { useHospitalPickerClaim } from "@/components/hcg/HospitalChip";

const AiChat = dynamic(() => import("@/components/ai/AiChat"), { ssr: false });
const AiSessions = dynamic(() => import("@/components/ai/AiSessions"), { ssr: false });

// A two-pane shell, as ChatGPT and Claude have it: the conversations in a clean left
// sidebar (New chat at its top), and the chat beside it.
//
// The old full-width header spent 72px of permanent vertical space on the product's name
// and a sentence describing it — read once on the first visit, then chrome forever.
// Identity now lives at the top of the sidebar, and the chat carries a slim contextual bar
// instead: which conversation you are in, and what you can do to it.
/** The controls Tab can reach inside `root`, in order. One the layout hides (no boxes, as
 *  under display: none) is left out, as the browser's own Tab skips it. */
function tabbables(root: HTMLElement | null): HTMLElement[] {
  if (!root) return [];
  return Array.from(root.querySelectorAll<HTMLElement>(TABBABLE)).filter((el) => el.getClientRects().length > 0);
}

export default function AiAnalystPage() {
  // The chat reads no hospital from the app (a question names its own, or the page context the
  // pop-up carries), so the header offers no picker here: a control shows only where it moves
  // a figure (DESIGN.md).
  useHospitalPickerClaim();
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
    // A full-bleed frame (data-page-frame): the shell drops <main>'s padding around it, so the page
    // fills exactly the room beside the menu, whatever its width, and the height below the header
    // AppHeader measures (--app-header-h). No fixed widths or header heights to go stale.
    <div data-page-frame="" className="ai-page flex relative bg-surface">
      <GlobalStyle rules={`
        /* dvh, with vh as the fallback: on a phone 100vh includes the URL bar, which put
           the composer underneath it */
        .ai-page { height: calc(100vh - var(--app-header-h)); height: calc(100dvh - var(--app-header-h)); }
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
          <div className="absolute inset-0 bg-scrim" onClick={closeDrawer} />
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
