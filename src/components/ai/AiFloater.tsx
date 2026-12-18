"use client";
import React, { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import { TbX, TbArrowsDiagonal, TbMessage2, TbPlus, TbHistory, TbChevronLeft } from "react-icons/tb";
import { useAiChat } from "@/context/AiChatContext";
import AnalystMark from "./AnalystMark";
import ExportMenu from "./ExportMenu";
import GlobalStyle from "./GlobalStyle";
import { BASE_CSS } from "./baseStyles";
import { exportConversation } from "./exportConversation";
import { launcherUnread } from "./chatLayout";
import { T } from "./theme";

// Loaded when the panel first opens, not with the page. The floater is mounted on every
// dashboard route, and a static import here carried the chat (react-markdown, micromark,
// and through it Plotly at 1.5 MB gzipped) onto Formulary, Spend and the home page even
// when nobody opened it. Hovering the launcher starts the download early. For the same
// reason the header's Export loads the export library only on the click
// (exportConversation imports it dynamically).
const AiChat = dynamic(() => import("./AiChat"), { ssr: false });
const AiSessions = dynamic(() => import("./AiSessions"), { ssr: false });
const warm = () => { void import("./AiChat"); };

/** The pop-up's launcher: a 48px square (4px corners) in HCG magenta's accent-deep with a white
 *  icon (6.12:1; DESIGN.md "Launcher"), the app's one magenta fill, and an 8px ink dot ringed in
 *  white when an answer finished while the pop-up was closed. While a one-screen overview fills the
 *  viewport (OneScreenShell, fit mode) it docks at 32px at the right end of the page bar, off the
 *  bottom-right chart it would cover. */
export function AiLauncher({ open, unread, onToggle, onWarm }: { open: boolean; unread: boolean; onToggle: () => void; onWarm?: () => void }) {
  const label = open ? "Close AI Analyst" : unread ? "Open AI Analyst, a new answer is ready" : "Open AI Analyst";
  return (
    <button type="button" onClick={onToggle} onMouseEnter={onWarm} onFocus={onWarm} aria-label={label} title={label}
      className="fixed z-[60] bottom-6 right-4 sm:right-6 w-12 h-12 rounded-control flex items-center justify-center bg-accent-deep text-surface shadow-overlay transition-colors duration-[120ms] ease-hcg hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent fit:onescreen:top-[calc(var(--app-header-h)+10px)] fit:onescreen:bottom-auto fit:onescreen:w-8 fit:onescreen:h-8 fit:onescreen:[&_svg]:size-4">
      {open ? <TbX size={22} aria-hidden="true" /> : <TbMessage2 size={23} strokeWidth={2} aria-hidden="true" />}
      {unread && !open ? (
        <span aria-hidden="true" className="absolute -top-1 -right-1 w-2 h-2 box-content rounded-full bg-ink ring-2 ring-surface" />
      ) : null}
    </button>
  );
}

export default function AiFloater() {
  const { open, setOpen, newChat, messages, busy } = useAiChat();
  const [showHistory, setShowHistory] = useState(false);
  // An answer that finishes while the pop-up is closed lights the launcher's dot until it opens.
  const [unread, setUnread] = useState(false);
  const wasBusyRef = useRef(busy);
  useEffect(() => {
    setUnread((u) => launcherUnread({ unread: u, wasBusy: wasBusyRef.current, busy, open }));
    wasBusyRef.current = busy;
  }, [busy, open]);
  const pathname = usePathname() || "";
  const router = useRouter();

  // On the dedicated /ai page the full view is already shown — hide the floater panel.
  const onAiPage = pathname.startsWith("/ai");

  return (
    <>
      {!onAiPage && <AiLauncher open={open} unread={unread} onToggle={() => setOpen(!open)} onWarm={warm} />}

      {/* Panel. Above the launcher; with the launcher docked in the page bar it opens under it
          instead, so the panel never covers the button that closes it. */}
      {open && !onAiPage && (
        <div
          className="fixed z-[60] bottom-[88px] right-4 sm:right-6 flex flex-col rounded-card overflow-hidden bg-surface border border-rule shadow-overlay h-[min(640px,calc(100dvh_-_132px))] fit:onescreen:top-[calc(var(--app-header-h)_+_52px)] fit:onescreen:bottom-auto fit:onescreen:h-[min(640px,calc(100dvh_-_var(--app-header-h)_-_72px))]"
          style={{ width: "min(420px, calc(100vw - 32px))", colorScheme: "light", animation: "aiPanelIn .24s cubic-bezier(.22,1,.36,1)" }}
        >
          <style jsx global>{`@keyframes aiPanelIn{from{opacity:0;transform:translateY(14px) scale(.98)}to{opacity:1;transform:translateY(0) scale(1)}}`}</style>
          <GlobalStyle rules={BASE_CSS} />
          <div className="relative z-10 flex items-center justify-between gap-2 h-[52px] px-2.5 flex-shrink-0" style={{ background: T.surface, borderBottom: `1px solid ${T.line}` }}>
            <div className="flex items-center gap-2.5 min-w-0">
              {showHistory ? (
                <button type="button" onClick={() => setShowHistory(false)} aria-label="Back to the chat" title="Back to the chat"
                  className="ai-h-icon w-8 h-8 inline-flex items-center justify-center flex-shrink-0"><TbChevronLeft size={18} aria-hidden="true" /></button>
              ) : <span className="hidden sm:inline-flex"><AnalystMark size={28} /></span>}
              <div className="min-w-0">
                <div className="text-[14px] font-semibold leading-[18px] truncate" style={{ color: T.ink }}>{showHistory ? "Conversations" : "HCG AI Analyst"}</div>
                {!showHistory && <div className="text-[12px] leading-4 truncate" style={{ color: T.mut }}>Grounded in your real data</div>}
              </div>
            </div>
            <div className="flex items-center gap-0.5 flex-shrink-0">
              <button type="button" onClick={() => { newChat(); setShowHistory(false); }} aria-label="New chat" title="New chat"
                className="ai-h-icon w-8 h-8 inline-flex items-center justify-center flex-shrink-0"><TbPlus size={17} aria-hidden="true" /></button>
              <button type="button" onClick={() => setShowHistory((v) => !v)} aria-label="History" title="History" aria-pressed={showHistory}
                className="ai-h-icon w-8 h-8 inline-flex items-center justify-center flex-shrink-0"><TbHistory size={16} aria-hidden="true" /></button>
              {/* The whole conversation; each answer has its own export under it. */}
              {messages.length > 0 && !showHistory ? (
                <ExportMenu label="Export conversation" trigger="header" placement="down-end"
                  onExcel={() => { void exportConversation(messages, "excel"); }} onPdf={() => { void exportConversation(messages, "pdf"); }} />
              ) : null}
              <button type="button" onClick={() => { setOpen(false); router.push("/ai"); }} aria-label="Expand to full page" title="Expand to full page"
                className="ai-h-icon w-8 h-8 inline-flex items-center justify-center flex-shrink-0"><TbArrowsDiagonal size={15} aria-hidden="true" /></button>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close" title="Close"
                className="ai-h-icon w-8 h-8 inline-flex items-center justify-center flex-shrink-0"><TbX size={17} aria-hidden="true" /></button>
            </div>
          </div>
          <div className="flex-1 min-h-0">
            {showHistory ? <AiSessions variant="panel" onPick={() => setShowHistory(false)} /> : <AiChat variant="floater" />}
          </div>
        </div>
      )}
    </>
  );
}
