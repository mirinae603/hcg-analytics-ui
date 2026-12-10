"use client";
// The main menu: a navy panel on the left, as in HCG's SCM Report Repository (asked for by HCG on
// 01-12-2026). On top the HCG icon and the app's name, with a « button that collapses the menu to
// an icon rail (» opens it again; the header's menu button does the same). Below, two groups that
// open and close: the Compliance Dashboard (its three dashboards, each with its own tabs as
// sub-items) and Other analytics (every other page of the app). The page on screen is
// highlighted, and its group and dashboard open when it is reached (the viewer can still close
// them); which ones are open is remembered per viewer (SidebarContext). Structure, matching and remembered state live in
// ./sidebarNav, which the node tests check.
//
// Colours are the --sidebar-* theme tokens (globals.css), never literals here. Every control is a
// native link or button, so the keyboard works in tree order with Enter and Space. On a phone the
// menu slides in over the page (Backdrop behind it) and closes when a link is picked.
import React, { useEffect, useMemo } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { IconType } from "react-icons";
import {
  TbPackage, TbShoppingCart, TbReportMedical, TbTelescope, TbChevronDown, TbChevronsLeft, TbChevronsRight,
  TbStack2, TbHourglass, TbCalendarTime, TbArrowsExchange, TbChartDonut, TbHeartbeat,
  TbBan, TbAlertTriangle, TbClockExclamation, TbRotateClockwise2, TbReportMoney,
  TbCoin, TbReceipt, TbTrendingDown, TbBuildingFactory2, TbMapPin, TbClockHour4, TbTruckDelivery, TbProgressCheck,
  TbPill, TbBuildingHospital, TbTargetArrow, TbRadar2, TbChartDots3, TbChartLine, TbCashBanknote, TbReload,
  TbHome, TbLogout2, TbMessage2, TbShieldCheck, TbClipboardList, TbStethoscope, TbBuildingBank, TbCoinRupee,
  TbReplace, TbListCheck, TbTags, TbPills, TbPresentationAnalytics, TbDownload, TbHistory, TbLayoutDashboard,
  TbChartBar, TbVaccine, TbX, TbCopy, TbAtom2,
} from "react-icons/tb";
import { useSidebar } from "@/context/SidebarContext";
import { useAuth } from "@/hooks/useAuth";
import { useLocationSearch } from "@/hooks/useLocationSearch";
import { APP_NAME } from "@/lib/appName";
import { monthLabel, useWindows, windowLabel, type Window } from "@/lib/useWindows";
import { activeTrail, buildMenu, type NavGroup, type NavItem, type NavLeaf, type Trail } from "./sidebarNav";

/** The menu's icons by sidebarNav IconKey: pages by name, KPI pages by their KPI key. */
const ICONS: Record<string, IconType> = {
  formulary: TbClipboardList, spend: TbCoinRupee, revenue: TbReportMoney,
  overview: TbLayoutDashboard, consumption: TbChartBar, mnc: TbVaccine, doctors: TbStethoscope, items: TbPill,
  scheme: TbBuildingBank, rules: TbListCheck, cash: TbCoinRupee, oof: TbReplace, prices: TbTags, generic: TbPills,
  duplicates: TbCopy, molecules: TbAtom2,
  home: TbHome, executive: TbPresentationAnalytics, ai: TbMessage2, inventory: TbPackage, procurement: TbShoppingCart,
  consumptionRevenue: TbReportMedical, history: TbHistory, forecasting: TbTelescope, demand: TbChartLine,
  cashflow: TbCashBanknote, replenish: TbReload, exports: TbDownload, admin: TbShieldCheck,
  "current-stock-value": TbStack2, "inventory-aging": TbHourglass, "days-on-hand": TbCalendarTime,
  "stock-change": TbArrowsExchange, "aging-distribution": TbChartDonut, "inventory-health-score": TbHeartbeat,
  "non-moving-inventory": TbBan, "inventory-risk": TbAlertTriangle, "near-expiry": TbClockExclamation,
  "inventory-turnover-ratio": TbRotateClockwise2, "inventory-valuation": TbReportMoney,
  "purchase-value": TbCoin, "monthly-purchase-value": TbReceipt, "procurement-variance": TbTrendingDown,
  "vendor-volume-contribution": TbBuildingFactory2, "purchase-by-location": TbMapPin,
  "procurement-cycle-time": TbClockHour4, "vendor-lead-time": TbTruckDelivery, "fill-rate": TbProgressCheck,
  "unit-sold-per-sku": TbPill, "consumption-by-department": TbBuildingHospital,
  "fulfillment-rate": TbTargetArrow, "stock-radar": TbRadar2, "aging-risk-forecast": TbChartDots3,
};
const iconOf = (key: string): IconType => ICONS[key] ?? TbChartDots3;

/** The AI Analyst keeps its own blue (its page and launcher use it), in the menu's lighter shade. */
const AI_ICON = "ai";

/** "Revenue history (Dec–May)": the older revenue page's months, from its window; the name alone
 *  while the window loads or when it is not built, rather than a guessed month. */
const REVENUE_HISTORY = "Revenue history";
function revenueHistoryName(w: Window | null | undefined): string {
  if (!w) return REVENUE_HISTORY;
  const mon = (ym: string) => monthLabel(ym).split(" ")[0];
  const a = mon(w.from), b = mon(w.to);
  return `${REVENUE_HISTORY} (${a === b ? a : `${a}–${b}`})`;
}

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-sidebar-focus";

/** A link row: the page on screen in the active blue with the coral marker, its trail in
 *  semibold. */
function Row({ leaf, depth, active, onTrail, onPick }: {
  leaf: NavLeaf; depth: 1 | 2; active: boolean; onTrail?: boolean; onPick: () => void;
}) {
  const Icon = iconOf(leaf.icon);
  return (
    <Link href={leaf.href} onClick={onPick} aria-current={active ? "page" : undefined} title={leaf.title ?? leaf.name}
      className={`relative flex min-w-0 flex-1 items-center gap-2.5 rounded-lg py-2 pr-2 transition-colors ${FOCUS} ${depth === 1 ? "pl-3 text-[13.5px]" : "pl-9 text-[12.75px]"} ${active ? "bg-sidebar-active text-sidebar-active-ink font-semibold" : `hover:bg-sidebar-raised ${onTrail ? "font-semibold text-sidebar-ink" : "text-sidebar-ink"}`}`}>
      {active && <span aria-hidden="true" className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-sidebar-marker" />}
      <Icon size={depth === 1 ? 18 : 15} aria-hidden="true" className={`flex-shrink-0 ${active ? "" : leaf.icon === AI_ICON ? "text-sidebar-ai" : "text-sidebar-muted"}`} />
      <span className="truncate">{leaf.name}</span>
    </Link>
  );
}

function Item({ item, trail, open, onToggle, onPick }: {
  item: NavItem; trail: Trail; open: boolean; onToggle: () => void; onPick: () => void;
}) {
  const kids = item.children ?? [];
  const listId = `menu-${item.href.replace(/[^a-z0-9]+/gi, "-")}`;
  // The item is the page itself when no child is (a portfolio's landing page).
  const self = trail.item === item.href && !trail.leaf;
  return (
    <li>
      <div className="flex items-center gap-0.5">
        <Row leaf={item} depth={1} active={self} onTrail={trail.item === item.href} onPick={onPick} />
        {kids.length > 0 && (
          <button type="button" onClick={onToggle} aria-expanded={open} aria-controls={listId} aria-label={`Show ${item.name} pages`}
            title={open ? `Hide ${item.name} pages` : `Show ${item.name} pages`}
            className={`flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg text-sidebar-muted hover:bg-sidebar-raised hover:text-sidebar-ink ${FOCUS}`}>
            <TbChevronDown size={15} aria-hidden="true" className={`transition-transform duration-200 ${open ? "" : "-rotate-90"}`} />
          </button>
        )}
      </div>
      {kids.length > 0 && open && (
        <ul id={listId} className="mt-0.5 flex flex-col gap-0.5">
          {kids.map((c) => (
            <li key={c.href} className="flex">
              <Row leaf={c} depth={2} active={trail.leaf === c.href} onPick={onPick} />
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

function Group({ group, trail, openKeys, toggleOpen, onPick }: {
  group: NavGroup; trail: Trail; openKeys: string[]; toggleOpen: (k: string) => void; onPick: () => void;
}) {
  const open = openKeys.includes(group.key);
  const listId = `menu-group-${group.key}`;
  return (
    <section className="mb-2">
      <button type="button" onClick={() => toggleOpen(group.key)} aria-expanded={open} aria-controls={listId}
        className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-sidebar-muted hover:text-sidebar-ink ${FOCUS}`}>
        <span>{group.label}</span>
        <TbChevronDown size={14} aria-hidden="true" className={`transition-transform duration-200 ${open ? "" : "-rotate-90"}`} />
      </button>
      {open && (
        <ul id={listId} className="flex flex-col gap-0.5">
          {group.items.map((it) => (
            <Item key={it.href} item={it} trail={trail}
              open={openKeys.includes(it.href)} onToggle={() => toggleOpen(it.href)} onPick={onPick} />
          ))}
        </ul>
      )}
    </section>
  );
}

/** The collapsed desktop rail: one icon per level-two entry, the group break as a rule. */
function Rail({ menu, trail, onPick }: { menu: NavGroup[]; trail: Trail; onPick: () => void }) {
  return (
    <ul className="flex flex-col items-center gap-1">
      {menu.map((g, i) => (
        <React.Fragment key={g.key}>
          {i > 0 && <li aria-hidden="true" className="my-1.5 h-px w-8 bg-sidebar-rule" />}
          {g.items.map((it) => {
            const Icon = iconOf(it.icon);
            const on = trail.item === it.href;
            return (
              <li key={it.href}>
                <Link href={it.href} onClick={onPick} title={it.name} aria-label={it.name} aria-current={on && !trail.leaf ? "page" : undefined}
                  className={`relative flex h-11 w-11 items-center justify-center rounded-xl transition-colors ${FOCUS} ${on ? "bg-sidebar-active text-sidebar-active-ink" : `hover:bg-sidebar-raised ${it.icon === AI_ICON ? "text-sidebar-ai" : "text-sidebar-muted"}`}`}>
                  {on && <span aria-hidden="true" className="absolute -left-3.5 top-2 bottom-2 w-[3px] rounded-r-full bg-sidebar-marker" />}
                  <Icon size={20} aria-hidden="true" />
                </Link>
              </li>
            );
          })}
        </React.Fragment>
      ))}
    </ul>
  );
}

const AppSidebar: React.FC = () => {
  const { isCollapsed, isMobileOpen, toggleSidebar, toggleMobileSidebar, openKeys, toggleOpen, ensureOpen } = useSidebar();
  const { logout, isAdmin } = useAuth();
  const pathname = usePathname() ?? "/";
  const search = useLocationSearch();
  const legacySales = useWindows()?.windows.legacy_sales;
  const menu = useMemo(() => buildMenu({
    isAdmin, revenueHistoryName: revenueHistoryName(legacySales), revenueHistoryWindow: legacySales ? windowLabel(legacySales) : undefined,
  }), [isAdmin, legacySales]);
  const trail = useMemo(() => activeTrail(menu, pathname, search), [menu, pathname, search]);
  // Reaching a page opens the way to it; closing it again is the viewer's.
  useEffect(() => {
    ensureOpen([trail.group, trail.item].filter((k): k is string => !!k));
  }, [trail.group, trail.item, ensureOpen]);
  // Picking a page closes the phone menu; the desktop menu stays as it is.
  const onPick = () => { if (isMobileOpen) toggleMobileSidebar(); };
  const signOut = () => { try { localStorage.removeItem("user"); } catch { /* storage blocked */ } logout(); onPick(); };
  const rail = isCollapsed;

  // On a phone the open menu lies over the sticky app header (z-50, later in the page), so its
  // own title row shows and it closes from its own button; on a desktop the two never overlap.
  return (
    <aside aria-label="Main menu"
      className={`fixed top-0 left-0 z-[60] lg:z-50 flex h-screen flex-col bg-sidebar text-sidebar-ink transition-[transform,width] duration-300 ease-out w-[288px] lg:w-[var(--sidebar-w,272px)] ${isMobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}`}>
      {/* The app's name and the collapse button */}
      <div className={`flex flex-shrink-0 items-center gap-2.5 border-b border-sidebar-rule ${rail ? "flex-col px-2 py-4" : "px-4 py-4"}`}>
        <Link href="/" onClick={onPick} title={`${APP_NAME} · Home`} aria-label={`${APP_NAME} · Home`}
          className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-sidebar-raised ${FOCUS}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/logo/hcg-butterfly.svg" alt="" width={26} height={24} />
        </Link>
        {!rail && <span className="min-w-0 flex-1 text-[15px] font-semibold leading-tight tracking-[-0.01em] text-sidebar-ink">{APP_NAME}</span>}
        <button type="button" onClick={toggleSidebar} aria-expanded={!rail} aria-label={rail ? "Expand menu" : "Collapse menu"} title={rail ? "Expand menu" : "Collapse menu"}
          className={`hidden h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg text-sidebar-muted hover:bg-sidebar-raised hover:text-sidebar-ink lg:flex ${FOCUS}`}>
          {rail ? <TbChevronsRight size={18} aria-hidden="true" /> : <TbChevronsLeft size={18} aria-hidden="true" />}
        </button>
        <button type="button" onClick={toggleMobileSidebar} aria-label="Close menu" title="Close menu"
          className={`flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg text-sidebar-muted hover:bg-sidebar-raised hover:text-sidebar-ink lg:hidden ${FOCUS}`}>
          <TbX size={18} aria-hidden="true" />
        </button>
      </div>

      <nav aria-label="Pages" className={`no-scrollbar flex-1 overflow-y-auto ${rail ? "px-3.5 py-3" : "px-2.5 py-3"}`}>
        {rail
          ? <Rail menu={menu} trail={trail} onPick={onPick} />
          : menu.map((g) => (
            <Group key={g.key} group={g} trail={trail} openKeys={openKeys} toggleOpen={toggleOpen} onPick={onPick} />
          ))}
      </nav>

      <div className={`flex-shrink-0 border-t border-sidebar-rule py-3 ${rail ? "flex justify-center px-2" : "px-2.5"}`}>
        <button type="button" onClick={signOut} aria-label="Sign out" title="Sign out"
          className={`flex items-center gap-2.5 rounded-lg py-2 text-[13.5px] text-sidebar-ink hover:bg-sidebar-raised ${FOCUS} ${rail ? "h-11 w-11 justify-center" : "w-full pl-3 pr-2"}`}>
          <TbLogout2 size={18} aria-hidden="true" className="text-sidebar-marker" />
          {!rail && <span>Sign out</span>}
        </button>
      </div>
    </aside>
  );
};

export default AppSidebar;
