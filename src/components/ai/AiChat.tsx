"use client";
// The AI Analyst's chat: the controller behind the pop-up (variant "floater") and the /ai
// page (variant "page"). It owns every piece of state — the conversation, the held question,
// the scroll, the focus hand-offs, the voice conversation and what a screen reader hears —
// and lays the screen out the way ChatGPT and Claude do: the questions in grey bubbles on
// the right, the answers as plain prose (Turn.tsx), and one rounded composer at the bottom
// (Composer.tsx). An empty full page centres the composer under a greeting, with the
// suggested questions below it (StartScreen.tsx).
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { TbArrowDown, TbAlertTriangle, TbMenu2, TbEdit, TbX, TbListNumbers, TbClockExclamation, TbBuildingStore, TbCoin, TbBuildingHospital, TbChartLine, TbPill, TbStethoscope, TbScale, TbCurrencyRupee, TbArrowsExchange, TbShieldX } from "react-icons/tb";
import { useAiChat, AiMsg, AiPageContext } from "@/context/AiChatContext";
import { getUser } from "@/utils/auth";
import { exportExcel, exportPdf, type Turn } from "@/lib/aiExport";
import { ConversationNotice } from "./ConversationBar";
import { useTalk } from "@/hooks/useTalk";
import { NO_ANNOUNCEMENT, nextAnnouncement, type Announcement } from "@/utils/voice/conversationView";
import { focusAfterConversation, focusLost } from "@/utils/voice/focus";
import { T } from "./theme";
import GlobalStyle from "./GlobalStyle";
import { CHAT_CSS } from "./chatStyles";
import { BASE_CSS } from "./baseStyles";
import { ChatTurn, type TurnBlock } from "./Turn";
import ExportMenu from "./ExportMenu";
import { exportConversation } from "./exportConversation";
import Composer from "./Composer";
import { Greeting, Starters, type Starter } from "./StartScreen";
import { CENTRED_MEDIA, answerAnnouncement, composerPlacement, placeholderFor, showThinkingLine, statusDelay, type ChatVariant } from "./chatLayout";

/** Six starters, each an actual executive question with the section it comes from and a
 *  glyph for the shape of the answer. Six, laid out 3x2, because that is the size at which
 *  a starter grid reads as "here is what this can do" rather than as four leftovers.
 *
 *  The sales trend leads because it is the question that used to fail ("the sales data
 *  does not have a monthly breakdown") and now has a monthly table behind it. It took the
 *  net-inventory-days card's place, which only repeated a figure the dashboard shows. */
const DEFAULT_STARTERS: Starter[] = [
  { q: "Show the monthly sales trend of Keytruda",          h: "Sales trend",       s: "One brand, month by month.",    icon: TbChartLine },
  { q: "What should we order first, and why?",              h: "Reorder priority",  s: "Ranked by risk and lead time.", icon: TbListNumbers },
  { q: "How much stock is expiring in 90 days?",            h: "Expiry risk",       s: "Value, quantity and items.",    icon: TbClockExclamation },
  { q: "Which vendors do we spend the most with?",          h: "Procurement",       s: "Spend concentration by vendor.", icon: TbBuildingStore },
  { q: "How much cash do we need to restock next month?",   h: "Budget",            s: "Cash needed to hold cover.",    icon: TbCoin },
  { q: "Which hospitals hold the most idle stock?",         h: "Inventory health",  s: "Slow movers by site.",          icon: TbBuildingHospital },
];

/** Page-aware starters were held back until the AI could read the formulary and spend
 *  reports; it now can, through the get_kpi report keys (formulary-compliance, brand-rules,
 *  scheme-brand-saving, attis-saving, cash-tpa-margin-loss). Set false to fall back to the
 *  default starters on every page. */
const AI_SEES_FORMULARY_SPEND = true;

/** The starters for the page the user came from, with the tab they were on leading.
 *  The question text names the month and hospital itself rather than leaning on the hidden
 *  page context: the context is not stored, and a question read back later in the history
 *  must still say what it asked. */
function startersFor(ctx: AiPageContext | null): Starter[] {
  if (!ctx || !AI_SEES_FORMULARY_SPEND) return DEFAULT_STARTERS;
  const M = ctx.monthLabel || "the latest month";
  const inM = ctx.month === "ALL" ? `from ${M}` : `in ${M}`;
  const atH = ctx.hospital && ctx.hospital !== "All Hospitals" ? ` at ${ctx.hospital}` : "";
  const lead = (list: Starter[], first?: number) => (first == null || !list[first] ? list : [list[first], ...list.filter((_, j) => j !== first)]);

  if (ctx.page === "formulary") {
    const list: Starter[] = [
      ctx.month === "ALL"
        ? { q: `How has formulary compliance moved month by month ${inM}${atH}?`, h: "Compliance trend", s: "Pooled, month on month.", icon: TbScale }
        : { q: `What is formulary compliance ${inM}${atH}, and how does it compare with the previous month?`, h: "Compliance now", s: "With the month-on-month move.", icon: TbScale },
      { q: `Which 10 doctors have the lowest formulary compliance ${inM}${atH}?`, h: "Doctors", s: "Lowest compliance first.", icon: TbStethoscope },
      { q: `Which items outside the formulary have the most spend ${inM}${atH}?`, h: "Off-formulary spend", s: "Biggest items first.", icon: TbPill },
      { q: `How does IP compare with OP formulary compliance ${inM}${atH}?`, h: "IP vs OP", s: "Both patient types.", icon: TbChartLine },
      { q: `Which hospitals have the lowest formulary compliance ${inM}?`, h: "By hospital", s: "Every site ranked.", icon: TbBuildingHospital },
      { q: `How much did we spend on restricted scheme brands for GOV patients ${inM}${atH}?`, h: "Scheme brands", s: "GOV-billed spend only.", icon: TbListNumbers },
      { q: `Which doctors gave restricted brands to scheme patients ${inM}?`, h: "Brand rules", s: "Restricted brands, scheme patients.", icon: TbShieldX },
    ];
    const first: Record<string, number> = { doctors: 1, items: 2, scheme: 5, rules: 6 };
    return lead(list, first[ctx.view || ""]).slice(0, 6);
  }

  // Spend: each section's three in the same order (overview, doctors, brands) so the tab
  // being viewed can lead; then the other section's openers.
  const bySection: Record<string, Starter[]> = {
    scheme: [
      { q: `What is the total missed saving where a cheaper suggested brand existed for scheme patients ${inM}${atH}?`, h: "Scheme saving", s: "Against the suggested brands.", icon: TbCurrencyRupee },
      { q: `Which doctors account for the most missed scheme saving ${inM}${atH}?`, h: "Scheme doctors", s: "Most missed saving first.", icon: TbStethoscope },
      { q: `What are the top 10 brand switches by missed saving for scheme patients ${inM}${atH}?`, h: "Brand switches", s: "Used brand vs suggested.", icon: TbArrowsExchange },
    ],
    cash: [
      { q: `How much margin did we lose on Cash & TPA patients ${inM}, by hospital?`, h: "Cash & TPA loss", s: "Every site ranked.", icon: TbCurrencyRupee },
      { q: `Which doctors drive the most Cash & TPA margin loss ${inM}${atH}?`, h: "Cash & TPA doctors", s: "Most loss first.", icon: TbStethoscope },
      { q: `Which brands cause the most margin loss for Cash & TPA patients ${inM}${atH}?`, h: "Loss by brand", s: "Biggest losses first.", icon: TbPill },
    ],
  };
  const section = ctx.section && bySection[ctx.section] ? ctx.section : "scheme";
  const own = lead(bySection[section], ({ doctors: 1, items: 2 } as Record<string, number>)[ctx.view || ""]);
  const others = Object.keys(bySection).filter((k) => k !== section);
  const rest = [0, 1, 2].flatMap((i) => others.map((k) => bySection[k][i]));
  return [...own, ...rest].slice(0, 6);
}

function greeting(): string {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

/** Group the flat message stream into TURNS. The transcript arrives as separate messages
 *  (question, answer text, chart, table) and used to render as separate stacked blocks,
 *  which is why a two-line answer left a table floating on its own above 600px of dead
 *  space. A turn is one unit of work and should read as one. */
function groupIntoTurns(msgs: AiMsg[]): TurnBlock[] {
  const out: TurnBlock[] = [];
  let cur: TurnBlock | null = null;
  for (const m of msgs) {
    if (m.role === "user") {
      // `cid` first: the backend's id replaces the optimistic one mid-turn, and keying on
      // `id` remounted the whole turn (and replayed its fade-in) at that moment
      cur = { qid: m.cid ?? m.id, question: m.text || "", at: m.at, ctx: m.ctx, texts: [], figures: [], tables: [] };
      out.push(cur);
    } else {
      if (!cur) { cur = { qid: `orphan-${m.id}`, question: "", at: m.at, texts: [], figures: [], tables: [] }; out.push(cur); }
      if (m.kind === "text") cur.texts.push(m);
      else if (m.kind === "plotly") cur.figures.push(m);
      else if (m.kind === "table") cur.tables.push(m);
    }
  }
  return out;
}

/** One turn's question, answer and evidence, for exporting that turn alone. */
function buildTurnAt(messages: AiMsg[], id: string): Turn {
  const i = messages.findIndex((x) => x.id === id);
  const turn: Turn = { question: "", answer: "", figures: [], tables: [] };
  for (let j = i - 1; j >= 0; j--) { if (messages[j].role === "user") { turn.question = messages[j].text || ""; break; } }
  for (let j = i; j < messages.length; j++) {
    const m = messages[j];
    if (j > i && m.role === "user") break;
    if (m.role === "bot") {
      if (m.kind === "text") turn.answer += (turn.answer ? "\n\n" : "") + (m.text || "");
      else if (m.kind === "plotly" && m.figure) turn.figures.push(m.figure);
      else if (m.kind === "table" && m.table) turn.tables.push(m.table);
    }
  }
  return turn;
}

/** Whether the window is roomy enough to centre the empty page's composer (chatLayout's
 *  CENTRED_MEDIA), kept current as the window is resized or turned. AiChat is client-only
 *  (loaded with ssr: false), so the first render can read the media query directly. */
function useRoomy(): boolean {
  const [roomy, setRoomy] = useState(() => typeof window !== "undefined" && !!window.matchMedia?.(CENTRED_MEDIA).matches);
  useEffect(() => {
    const mq = window.matchMedia?.(CENTRED_MEDIA);
    if (!mq) return;
    const sync = () => setRoomy(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  return roomy;
}

export default function AiChat({ variant = "floater", onOpenSessions, sessionsOpen }: {
  variant?: ChatVariant;
  /** The page's drawer of conversations, below md (the header's menu button opens it). */
  onOpenSessions?: () => void;
  /** Whether that drawer is open, for the menu button's aria-expanded. */
  sessionsOpen?: boolean;
}) {
  const { messages, busy, step, send, stop, deep, setDeep, regenerate, newChat, activeSession, loadingActive, currentUserId, pageContext, dismissPageContext } = useAiChat();
  const stillLoadingHistory = loadingActive && !!activeSession && !activeSession.loaded;
  const starters = useMemo(() => startersFor(pageContext), [pageContext]);
  const [input, setInput] = useState("");
  /** A question typed while an answer is still being written; sent when that answer ends. */
  const [queued, setQueued] = useState<string | null>(null);
  /** Why the last question never left (no chat could be started). */
  const [sendErr, setSendErr] = useState<string | null>(null);
  /** The dictation mic is recording or turning a clip into text (Talk waits for it). */
  const [dictating, setDictating] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLDivElement>(null);
  /** The hands-free conversation, live or standard: Talk, the row at the top of the
   *  composer, spoken replies. */
  const voice = useTalk({ composerHasText: !!input.trim(), dictating, rootRef });
  const conversing = voice.view.active;
  // A conversation that ends on an error (mic blocked, voice down) says so in the error row.
  const voiceNotice = voice.view.notice;
  useEffect(() => { if (voiceNotice?.kind === "error") setSendErr(voiceNotice.text); }, [voiceNotice]);
  /** Dictated words join what is already typed, for the user to check; then the box takes
   *  the keyboard back. */
  const onHeard = useCallback((heard: string) => {
    setInput((cur) => (cur.trim() ? `${cur.trimEnd()} ${heard}` : heard));
    composerRef.current?.querySelector("textarea")?.focus({ preventScroll: true });
  }, []);
  const talkRef = useRef<HTMLButtonElement>(null);
  const barEndRef = useRef<HTMLButtonElement>(null);
  // Talk and the bar replace each other, so the button just pressed is always the one that
  // goes, and focus would fall to the top of the page. Starting puts it on the bar's End;
  // ending puts it back on Talk, or in the composer. Only when focus was lost: if the user
  // has already moved it somewhere, it stays there.
  const wasConversingRef = useRef(false);
  useEffect(() => {
    const was = wasConversingRef.current;
    wasConversingRef.current = conversing;
    if (was === conversing || !focusLost(document.activeElement, document.body)) return;
    if (conversing) { barEndRef.current?.focus({ preventScroll: true }); return; }
    const to = focusAfterConversation({
      talkShown: !!talkRef.current,
      talkEnabled: !!talkRef.current && !talkRef.current.disabled,
      hoverPointer: !!window.matchMedia?.("(hover: hover)").matches,
    });
    if (to === "talk") talkRef.current?.focus({ preventScroll: true });
    else if (to === "composer") composerRef.current?.querySelector("textarea")?.focus({ preventScroll: true });
  }, [conversing]);
  /** What a screen reader hears of the conversation, in two visually hidden live regions that
   *  are always on the page (one that appears already holding its text usually is not read).
   *  The status region says the status when the conversation moves to a new kind of moment
   *  (nextAnnouncement: not while the user speaks, and not again for a noise that was not a
   *  question), then the closing line. The caption region says the reply when it is not
   *  spoken aloud, once, when it arrives: on its own, so a status change does not read it
   *  again into the open mic. */
  const [announced, setAnnounced] = useState<Announcement>(NO_ANNOUNCEMENT);
  const nextAnnounced = conversing ? nextAnnouncement(announced, voice.view) : NO_ANNOUNCEMENT;
  // Kept in state, set while rendering (React's "previous value" pattern), so the region
  // changes in the same render as the bar rather than one frame behind it.
  if (nextAnnounced !== announced) setAnnounced(nextAnnounced);
  const voiceAnnouncement = conversing ? nextAnnounced.text
    : voiceNotice?.kind === "info" ? voiceNotice.text : "";
  const voiceCaption = voice.view.unspoken;
  const [atBottom, setAtBottom] = useState(true);
  // The header has no edge while the document is at rest and gains its rule hairline once
  // content runs under it — without that the sticky bar and the first question read as
  // one block and you cannot tell there is more above. A hairline, never a shadow.
  const [scrolled, setScrolled] = useState(false);
  // read once — this comes from localStorage and does not change inside a session
  const firstName = useMemo(() => getUser()?.firstName?.trim() || "", []);
  const scrollRef = useRef<HTMLDivElement>(null);
  const turns = groupIntoTurns(messages);
  /** Once the answer has started writing itself it IS the progress indicator, and the
   *  thinking line must not come back. It used to key off `m.streaming`, which flips to
   *  false the instant the text finalises — while `busy` stays true for another second or
   *  two as the chart and table are built. So the shimmer reappeared UNDER the completed
   *  answer and sat there: measured at 1500ms text done, 1800ms shimmer back, 1950ms gone.
   *  That flicker is most of what read as "messed up". */
  const lastTurn = turns[turns.length - 1];
  const answerStarted = !!lastTurn?.texts.some((t) => (t.text || "").trim());
  /** The question being answered is the voice conversation's: its bar carries the thinking. */
  const voiceTurn = voice.view.ownTurn;
  const atBottomRef = useRef(true);

  /** Only a deliberate move UP detaches the view from the bottom.
   *
   *  The obvious rule — "following = we are near the bottom" — is wrong here, because it
   *  is evaluated during a scroll event that our OWN follower just caused, against a
   *  layout that is still growing. A chart mounting adds ~500px between the scroll and
   *  the handler, so `near` reads false, following switches itself off, and the answer
   *  stops being followed halfway down. Measured: the view stopped 467px short every time.
   *
   *  Arriving at the bottom always re-arms; growth underneath never detaches. */
  const lastTopRef = useRef(0);
  const onScroll = () => {
    const el = scrollRef.current; if (!el) return;
    const top = el.scrollTop;
    const near = el.scrollHeight - top - el.clientHeight < 120;
    const movedUp = top < lastTopRef.current - 2;
    lastTopRef.current = top;
    if (near) atBottomRef.current = true;
    else if (movedUp) atBottomRef.current = false;
    setAtBottom(atBottomRef.current);
    setScrolled(top > 6);
  };
  const scrollToBottom = (smooth = true) => scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: smooth ? "smooth" : "auto" });

  /** Stay pinned to the bottom while an answer is being written.
   *
   *  The old version scrolled from an effect on `[messages, step, busy]`, which is the
   *  wrong trigger: the message arrives, the effect runs, and only THEN does the content
   *  actually get taller — markdown lays out, the table mounts, and Plotly sets the
   *  chart's height asynchronously well after React is done. So it scrolled to where the
   *  bottom used to be and stopped, leaving 700px of answer below the fold with the view
   *  still at scrollTop 0. It also used `behavior: "smooth"` on every token, so each
   *  animation was cancelled by the next one and the view never arrived anywhere.
   *
   *  Watching the content box instead catches every one of those growth events, whenever
   *  they happen and whatever caused them. Jumps are instant here on purpose: smooth is
   *  for a deliberate jump you asked for (the button below), not for keeping up with text
   *  that is still arriving. */
  const roRef = useRef<ResizeObserver | null>(null);
  /** Following is for TEXT ONLY, and only while it is still being written.
   *
   *  The evidence a turn rests on — a 414px chart, a 10-row table — mounts all at once
   *  after the prose has finished. Pinning to the bottom through that drags the view down
   *  by ~900px in a single frame, which threw the question (and the answer you were
   *  reading) off the top of the screen the moment the chart appeared. Measured: the
   *  question sat at y=69 while the answer streamed, then jumped to y=-871.
   *
   *  So the observer keeps up with arriving tokens and then lets go. Charts and tables
   *  land quietly below the fold and you scroll to them when you are ready. */
  const streamingRef = useRef(false);
  streamingRef.current = messages.some((m) => m.streaming);
  const followRef = useCallback((node: HTMLDivElement | null) => {
    roRef.current?.disconnect();
    roRef.current = null;
    if (!node || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      const el = scrollRef.current;
      if (el && atBottomRef.current && streamingRef.current) el.scrollTop = el.scrollHeight;
    });
    ro.observe(node);
    roRef.current = ro;
  }, []);
  useEffect(() => () => roRef.current?.disconnect(), []);

  /** ASK → the question travels to the top and stays there while the answer fills in
   *  underneath it.
   *
   *  Chasing the bottom (what this did before) is the wrong model for an answer that
   *  arrives in pieces: the view jumps as each chart and table mounts, and the question —
   *  the thing that gives the answer its meaning — is pushed off the top of the screen
   *  before you have read a word of the reply. Anchoring the question instead means the
   *  screen settles once, at the moment you ask, and then nothing moves until the answer
   *  is genuinely longer than a screenful.
   *
   *  It only works because the last turn is given a screen's worth of min-height (see
   *  `--ai-vh` below) — without that there is nothing under a short answer to scroll
   *  against, and the question cannot reach the top. Bottom-following still runs from the
   *  ResizeObserver, and is a no-op until the answer actually overflows, at which point it
   *  takes over and keeps up with the text. */
  const lastTurnRef = useRef<HTMLDivElement | null>(null);
  const turnCount = turns.length;
  useEffect(() => {
    const el = scrollRef.current, node = lastTurnRef.current;
    if (!el || !node) return;
    atBottomRef.current = true; setAtBottom(true);
    const top = node.offsetTop - 20;
    lastTopRef.current = top;
    el.scrollTo({ top, behavior: turnCount > 1 ? "smooth" : "auto" });
  }, [turnCount]);

  /** The scroll viewport's height, published as a CSS variable so the last turn can
   *  reserve a screenful and the question above it has somewhere to travel to. */
  useEffect(() => {
    const el = scrollRef.current; if (!el || typeof ResizeObserver === "undefined") return;
    const set = () => el.style.setProperty("--ai-vh", `${el.clientHeight}px`);
    set();
    const ro = new ResizeObserver(set); ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Any programmatic send (typed input, a follow-up chip, a starter suggestion) should
  // resume auto-scroll-to-bottom, even if the user had scrolled up to read a prior answer —
  // otherwise clicking a chip silently starts a new turn with no visible scroll to it.
  const sendAndFollow = (q: string) => { atBottomRef.current = true; lastTopRef.current = scrollRef.current?.scrollTop ?? 0; setAtBottom(true); setSendErr(null); return send(q); };

  /** Ask now, or, while an answer is still being written, hold the question and send it
   *  when that answer finishes. The composer used to be disabled for the whole stream,
   *  including the second or two of follow-up generation after the answer looked done.
   *  A question that finds the chat taken after all (a spoken question held for the same
   *  moment went first) is held the same way. If the question never leaves (no chat could
   *  be started), the text goes back in the box: it used to be cleared and nothing said why. */
  const ask = async (q: string) => {
    if (busy) { setQueued(q); return; }
    const result = await sendAndFollow(q);
    if (result === "busy") setQueued(q);
    else if (result === "failed") {
      setInput((cur) => cur || q);
      setSendErr("Couldn't start a new chat. Your question is back in the box; please try again.");
    }
  };
  const submit = () => { const q = input.trim(); if (!q) return; setInput(""); void ask(q); };

  // Send the held question once the current answer is finished.
  useEffect(() => {
    if (busy || !queued) return;
    const q = queued;
    setQueued(null);
    void ask(q);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busy, queued]);

  /** What a screen reader hears of a typed question's answer, in a polite status region: the
   *  step being worked on while it waits (at most every STATUS_GAP_MS, so a fast run of steps
   *  is not read out one over another), then "Answer ready" and the answer's first sentence.
   *  A spoken question's bar has its own announcements (above). */
  const [chatStatus, setChatStatus] = useState("");
  const statusAtRef = useRef(0);
  const waiting = showThinkingLine({ isLast: true, busy, answerStarted, voiceTurn });
  const waitingText = step || (deep ? "Starting deep analysis" : "Thinking");
  useEffect(() => {
    if (!waiting) return;
    const say = () => { statusAtRef.current = Date.now(); setChatStatus(waitingText); };
    const wait = statusDelay(statusAtRef.current, Date.now());
    if (!wait) { say(); return; }
    const t = setTimeout(say, wait);
    return () => clearTimeout(t);
  }, [waiting, waitingText]);
  const announcedBusyRef = useRef(false);
  useEffect(() => {
    const was = announcedBusyRef.current;
    announcedBusyRef.current = busy;
    if (!was || busy || !lastTurn || voiceTurn) return;
    const text = lastTurn.texts.map((t) => t.text || "").filter(Boolean).join("\n\n");
    if (!text) return;
    statusAtRef.current = Date.now();
    setChatStatus(answerAnnouncement({ text, error: lastTurn.texts.some((t) => t.error) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busy]);

  // Hand the keyboard back when an answer finishes, if focus is still in the chat (or
  // nowhere). Pointer devices only: on a phone it would pop the keyboard over the answer.
  const wasBusyRef = useRef(false);
  useEffect(() => {
    if (wasBusyRef.current && !busy && window.matchMedia?.("(hover: hover)").matches) {
      const ae = document.activeElement;
      if (!ae || ae === document.body || rootRef.current?.contains(ae)) {
        composerRef.current?.querySelector("textarea")?.focus({ preventScroll: true });
      }
    }
    wasBusyRef.current = busy;
  }, [busy]);

  /** Export just this turn — the question, its answer, and the charts/tables it rests on. */
  const exportTurn = async (msgId: string, kind: "excel" | "pdf") => {
    const turn = buildTurnAt(messages, msgId);
    if (kind === "excel") await exportExcel([turn], "hcg-ai-answer");
    else await exportPdf([turn], turn.question || "HCG AI Answer");
  };
  const exportAll = (kind: "excel" | "pdf") => exportConversation(messages, kind);

  const roomy = useRoomy();
  const centred = composerPlacement({ variant, hasMessages: messages.length > 0, loadingHistory: stillLoadingHistory, roomy }) === "centred";
  const heading = `${greeting()}${firstName ? `, ${firstName}!` : "!"}`;
  const lastIndex = turns.length - 1;

  // The root's children sit in FIXED slots, each present or null, so the composer's dock is
  // never moved to another parent or position: a remount would cut off a dictation, drop the
  // focus on End and close the @ picker the moment the first question moves the composer
  // from the centre of the empty page to the bottom.
  return (
    <div ref={rootRef} data-ai-variant={variant} className={`flex flex-col h-full min-h-0${centred ? " overflow-y-auto" : ""}`}
         style={{ background: T.canvas, colorScheme: "light" }}>
      <GlobalStyle rules={BASE_CSS} />
      <GlobalStyle rules={CHAT_CSS} />

      {/* A document has a title bar: which conversation you are in, and what you can do to
          it. A hairline appears only once content runs under it. */}
      {variant === "page" ? (
        <header className="ai-head sticky top-0 flex items-center gap-3 flex-shrink-0 h-[52px] px-4 sm:px-6 z-20"
                style={{ background: T.canvas, borderBottom: `1px solid ${scrolled ? T.line : "transparent"}` }}>
          {onOpenSessions ? (
            <button type="button" onClick={onOpenSessions} aria-label="Conversations" title="Conversations" aria-expanded={!!sessionsOpen}
              className="ai-h-icon md:hidden -ml-1 w-8 h-8 inline-flex items-center justify-center flex-shrink-0"><TbMenu2 size={18} aria-hidden="true" /></button>
          ) : null}
          <div className="min-w-0 flex items-baseline gap-2">
            <h1 className="text-[15px] font-semibold truncate" style={{ color: T.ink }}>
              {activeSession?.title || "New conversation"}
            </h1>
            {activeSession?.createdBy && (
              <span className="text-[12px] whitespace-nowrap hidden sm:inline" style={{ color: T.mut }}>
                · started by {activeSession.createdBy.id === currentUserId ? "you" : (activeSession.createdBy.name || activeSession.createdBy.email)}
              </span>
            )}
          </div>
          <div className="ml-auto flex items-center gap-1.5 flex-shrink-0">
            {messages.length > 0 ? (
              <ExportMenu label="Export conversation" trigger="pill" placement="down-end" onExcel={() => exportAll("excel")} onPdf={() => exportAll("pdf")} />
            ) : null}
            {/* From md up the sidebar holds New chat. */}
            <button type="button" onClick={newChat} aria-label="New chat" title="New chat"
              className="ai-h-icon md:hidden w-8 h-8 inline-flex items-center justify-center flex-shrink-0"><TbEdit size={17} aria-hidden="true" /></button>
          </div>
        </header>
      ) : null}

      {centred ? <div className="flex-1 min-h-[24px]" /> : null}

      {/* The scroll area is always on the page, even holding only the greeting, so its
          height observer (--ai-vh) binds once; it stays `relative` with nothing positioned
          between it and the turns, so a turn's offsetTop is measured from it. */}
      <div ref={scrollRef} onScroll={onScroll} className={`ai-scroll scroll-inner relative ${centred ? "flex-none" : "flex-1 min-h-0"}`}
           style={centred ? { overflow: "visible" } : { overflowX: "hidden", overflowY: "auto" }}>
        {stillLoadingHistory ? (
          <div className="ai-thread">
            <div aria-busy="true" aria-label="Loading conversation">
              <div className="flex justify-end"><div className="ai-sk h-[40px] w-[46%]" style={{ borderRadius: T.r2 }} /></div>
              <div className="mt-6 space-y-2.5">
                <div className="ai-sk h-[13px] w-full" />
                <div className="ai-sk h-[13px] w-[94%]" />
                <div className="ai-sk h-[13px] w-[71%]" />
              </div>
              <div className="ai-sk h-[190px] w-full mt-6" style={{ borderRadius: T.r2 }} />
            </div>
          </div>
        ) : messages.length === 0 ? (
          centred ? (
            <div className="ai-start-col pb-6" style={{ paddingInline: "var(--ai-gutter)" }}>
              <Greeting variant={variant} heading={heading} />
            </div>
          ) : (
            <div className="min-h-full flex flex-col justify-center py-8" style={{ paddingInline: "var(--ai-gutter)" }}>
              <Greeting variant={variant} heading={heading} />
              <div className="mt-6"><Starters starters={starters} layout="list" onAsk={(q) => void ask(q)} /></div>
            </div>
          )
        ) : (
          <div ref={followRef} className="ai-thread">
            {turns.map((t, i) => (
              <div key={t.qid} ref={i === lastIndex ? lastTurnRef : undefined} className="ai-msg">
                <ChatTurn turn={t} isLast={i === lastIndex} busy={busy}
                  onOption={(o) => void ask(o)}
                  onExport={t.texts.length ? (kind) => exportTurn(t.texts[t.texts.length - 1].id, kind) : undefined}
                  onRegenerate={i === lastIndex && !busy && t.texts.length ? regenerate : undefined} />
                {/* One quiet line, not a growing checklist: the step being worked on, updated
                    in place. Once tokens arrive it goes for good — the answer writing itself
                    IS the progress indicator. Inside the last turn, so it takes neither the
                    gap between turns nor the last turn's reserved height. Left out for a
                    spoken question, whose bar says "Thinking…" (showThinkingLine). */}
                {showThinkingLine({ isLast: i === lastIndex, busy, answerStarted, voiceTurn }) ? (
                  <div className="ai-c-thinking mt-5 flex items-center gap-2.5">
                    <span aria-hidden="true" className="ai-pulse w-2 h-2 rounded-full flex-shrink-0" />
                    <span className="ai-shimmer truncate">{step || (deep ? "Starting deep analysis" : "Thinking")}</span>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="ai-dock relative flex-shrink-0" style={{ background: T.canvas }}>
        <div className="ai-dock-col relative">
          {!atBottom && messages.length > 0 && !centred ? (
            <button type="button" onClick={() => { atBottomRef.current = true; setAtBottom(true); scrollToBottom(); }} aria-label="Scroll to latest" title="Scroll to latest"
              className="ai-jump absolute -top-11 left-1/2 -translate-x-1/2 w-9 h-9 rounded-control flex items-center justify-center z-10"
              style={{ background: T.surface, boxShadow: T.pop, border: `1px solid ${T.line}`, color: T.mut }}>
              <TbArrowDown size={16} aria-hidden="true" />
            </button>
          ) : null}
          {sendErr ? (
            <div role="alert" className="flex items-start gap-2 mb-2 px-3 py-2 text-[13px]"
                 style={{ background: T.badBg, color: T.bad, borderRadius: T.r }}>
              <TbAlertTriangle size={14} className="flex-shrink-0 mt-[2px]" aria-hidden="true" />
              <span className="flex-1">{sendErr}</span>
              <button type="button" onClick={() => setSendErr(null)} aria-label="Dismiss" className="ai-ghost w-8 h-8 -my-1.5 -mr-1.5 rounded-control flex items-center justify-center flex-shrink-0"><TbX size={14} aria-hidden="true" /></button>
            </div>
          ) : null}
          <div role="status" aria-live="polite" className="sr-only">{chatStatus}</div>
          <div role="status" aria-live="polite" className="sr-only">{voiceAnnouncement}</div>
          <div aria-live="polite" className="sr-only">{voiceCaption}</div>
          {conversing ? null : <ConversationNotice notice={voiceNotice} />}
          {queued ? (
            <div className="flex items-center gap-2 mb-2 px-1 text-[12px] min-w-0" style={{ color: T.mut }}>
              <span className="truncate">Next: {queued}</span>
              <span className="hidden sm:inline flex-shrink-0" style={{ color: T.mut }}>· sends when this answer finishes</span>
              <button type="button" onClick={() => setQueued(null)} className="ai-link ml-auto flex-shrink-0 h-8 px-1 text-[12px] font-semibold" style={{ color: T.ink }}>Cancel</button>
            </div>
          ) : null}
          <Composer variant={variant} input={input} setInput={setInput} onSubmit={submit} busy={busy}
            deep={deep} setDeep={setDeep} pageContext={pageContext} onDismissPageContext={dismissPageContext}
            placeholder={placeholderFor({ hasMessages: messages.length > 0, pageLabel: pageContext?.label })}
            voice={voice} conversing={conversing} dictating={dictating} setDictating={setDictating}
            onVoiceError={setSendErr} onStop={() => { setQueued(null); stop(); }} onHeard={onHeard}
            composerRef={composerRef} talkRef={talkRef} barEndRef={barEndRef} />
        </div>
      </div>

      {centred ? (
        <div className="pt-5" style={{ paddingInline: "var(--ai-dock)" }}>
          <Starters starters={starters} layout="grid" onAsk={(q) => void ask(q)} />
        </div>
      ) : null}
      {centred ? <div className="flex-1 min-h-[24px]" /> : null}
    </div>
  );
}
