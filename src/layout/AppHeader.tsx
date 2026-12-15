"use client";
// The app header (DESIGN.md "App header"): one 52px white row with a rule under it. On the left the
// menu button (below 1024px, where the menu is off-canvas) and the HCG logo, a link to Home (HCG
// asked for its logo in the bar on 14-12-2026; the menu names the product in its first group's
// heading, so the brand and the product are each said once). In the middle the hospital picker, only while no page holds it (lib/hospitalPicker):
// every page's strip places its own (hcg/HospitalChip), and Home, Admin and the AI Analyst, which
// the hospital does not change, claim it to draw none; the header's copy is the fallback while a
// page has no strip yet (the Executive overview's first load, or its failure). Never on the three
// dashboards, which have their own Unit filter. On the right "You are here" (PageTrail: the menu's
// group, the page's parent as a link, the page) and the user's initials, opening their menu with
// Sign out. On a phone the trail gives way to an icon Back (the page's logical parent, never raw
// browser history): the PageBar's <h1> right below names the page.
import React, { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { TbChevronLeft, TbMenu2, TbX } from "react-icons/tb";
import UserDropdown from "@/components/header/UserDropdown";
import RegionFilter from "@/components/header/RegionFilter";
import { buttonClass } from "@/components/hcg/Button";
import { useSidebar } from "@/context/SidebarContext";
import { useLocationSearch } from "@/hooks/useLocationSearch";
import { useMinWidth } from "@/hooks/useMinWidth";
import { parentOf } from "@/lib/nav";
import { isDashboardRoute } from "@/lib/appName";
import { hospitalPickerClaimed, subscribeHospitalPicker } from "@/lib/hospitalPicker";
import PageTrail from "./PageTrail";
import { trailCrumbs } from "./sidebarNav";
import { useMenu } from "./useMenu";

/** The wordmark's height in the bar, px: 26 from 640px, 22 on a phone (its width follows, ≈ 3:1). */
const LOGO_H = { wide: 26, phone: 22 } as const;

const AppHeader: React.FC = () => {
  const pathname = usePathname() ?? "/";
  const search = useLocationSearch();
  const back = parentOf(pathname);
  const { isMobileOpen, toggleMobileSidebar } = useSidebar();
  const pickerInPage = useSyncExternalStore(subscribeHospitalPicker, hospitalPickerClaimed, () => false);
  const { menu } = useMenu();
  const desktop = useMinWidth(1024);
  const phone = !useMinWidth(640);
  // From 1024px the whole trail; on a tablet the group's words go (the parent and the page stay).
  const crumbs = useMemo(() => {
    const all = trailCrumbs(menu, pathname, search);
    return desktop || all.length < 2 || all[0].href ? all : all.slice(1);
  }, [menu, pathname, search, desktop]);

  // The one-screen overviews size themselves to the viewport below this header
  // (100svh − --app-header-h), so publish its rendered height. Measured on the <header> itself,
  // which stays sticky.
  const headerRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    const root = document.documentElement;
    const write = () => root.style.setProperty("--app-header-h", `${el.offsetHeight}px`);
    write();
    const ro = new ResizeObserver(write);
    ro.observe(el);
    return () => { ro.disconnect(); root.style.removeProperty("--app-header-h"); };
  }, []);

  const logoH = phone ? LOGO_H.phone : LOGO_H.wide;
  return (
    <header ref={headerRef} className="sticky top-0 z-50 flex h-[53px] w-full items-center gap-2 border-b border-rule bg-surface px-3 sm:px-4 lg:gap-4 lg:px-6">
      <button type="button" onClick={toggleMobileSidebar} aria-label={isMobileOpen ? "Close menu" : "Open menu"} aria-expanded={isMobileOpen}
        className={`${buttonClass("icon")} flex-shrink-0 lg:hidden`}>
        {isMobileOpen ? <TbX size={20} aria-hidden="true" /> : <TbMenu2 size={20} aria-hidden="true" />}
      </button>
      <Link href="/" aria-label="HCG Hospitals · Home"
        className="flex flex-shrink-0 items-center rounded-mark focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent">
        {/* The client's mark as it ships, unchanged: no recolouring, no redraw. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/images/logo/hcg-wordmark.svg" alt="" height={logoH} width={Math.round((logoH * 232) / 78)} style={{ height: logoH, width: "auto" }} />
      </Link>
      {phone && back && (
        <Link href={back.href} aria-label={back.label} title={back.label} className={`${buttonClass("icon")} flex-shrink-0`}>
          <TbChevronLeft size={18} aria-hidden="true" />
        </Link>
      )}
      {/* Scrolls sideways only on a phone, where the picker can outgrow the row. */}
      <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-2 overflow-x-auto py-1 sm:overflow-visible">
        {!isDashboardRoute(pathname) && !pickerInPage && <RegionFilter />}
      </div>
      {!phone && <PageTrail crumbs={crumbs} className="w-1/2 max-w-[50%] flex-shrink" />}
      <UserDropdown />
    </header>
  );
};

export default AppHeader;
