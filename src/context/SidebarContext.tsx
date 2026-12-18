"use client";
// The main menu's state, shared by the menu (layout/AppSidebar), the header's menu button
// (layout/AppHeader) and the backdrop behind the phone menu (layout/Backdrop).
//
// On a desktop the menu is open (272px) or collapsed to an icon rail (72px): `toggleSidebar`
// flips it, from the menu's own « button or the header's. The width is published as --sidebar-w
// on <html>, which the admin layout's left margin reads, so the page moves with the menu. On a
// phone or tablet (below lg) the menu is off-canvas instead, opened and closed with
// `toggleMobileSidebar`, and never collapsed. Which groups and dashboards are open is remembered
// with the collapsed state, per viewer, in localStorage (sidebarNav SIDEBAR_STORAGE_KEY); a
// browser that blocks storage just starts from the default each time.
import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { DEFAULT_SIDEBAR_STATE, SIDEBAR_STORAGE_KEY, parseSidebarState, type SidebarState } from "@/layout/sidebarNav";

type SidebarContextType = {
  /** The desktop menu is the icon rail (always false below lg). */
  isCollapsed: boolean;
  isMobileOpen: boolean;
  toggleSidebar: () => void;
  toggleMobileSidebar: () => void;
  /** The groups (by key) and items (by href) the viewer has opened. */
  openKeys: string[];
  toggleOpen: (key: string) => void;
  /** Opens these groups and items (the way to the page on screen), leaving the rest as they are. */
  ensureOpen: (keys: string[]) => void;
};

const SidebarContext = createContext<SidebarContextType | undefined>(undefined);

export const useSidebar = () => {
  const context = useContext(SidebarContext);
  if (!context) {
    throw new Error("useSidebar must be used within a SidebarProvider");
  }
  return context;
};

/** The breakpoint the layout's margin starts at (Tailwind lg). */
const DESKTOP = "(min-width: 1024px)";

export const SidebarProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Nothing open until the remembered state is read, apart from the way to the page on screen
  // (AppSidebar opens it as it mounts, before this provider's own effect reads storage).
  const [state, setState] = useState<SidebarState>({ ...DEFAULT_SIDEBAR_STATE, open: [] });
  // Whether the remembered state has been read: until then nothing is written back over it.
  const [restored, setRestored] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [isDesktop, setIsDesktop] = useState(true);

  useEffect(() => {
    let saved = DEFAULT_SIDEBAR_STATE;
    try { saved = parseSidebarState(localStorage.getItem(SIDEBAR_STORAGE_KEY)); } catch { /* storage blocked: the default */ }
    setState((s) => ({ collapsed: saved.collapsed, open: [...new Set([...saved.open, ...s.open])] }));
    setRestored(true);
  }, []);
  useEffect(() => {
    if (!restored) return;
    try { localStorage.setItem(SIDEBAR_STORAGE_KEY, JSON.stringify(state)); } catch { /* storage blocked */ }
  }, [state, restored]);

  // The phone menu closes when the screen grows to a desktop (rotating a tablet).
  useEffect(() => {
    const mq = window.matchMedia(DESKTOP);
    const sync = () => { setIsDesktop(mq.matches); if (mq.matches) setIsMobileOpen(false); };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  // The width the page's margin follows.
  useEffect(() => {
    document.documentElement.style.setProperty("--sidebar-w", state.collapsed ? "var(--sidebar-w-collapsed)" : "var(--sidebar-w-open)");
  }, [state.collapsed]);

  const toggleSidebar = useCallback(() => setState((s) => ({ ...s, collapsed: !s.collapsed })), []);
  const toggleMobileSidebar = useCallback(() => setIsMobileOpen((o) => !o), []);
  const toggleOpen = useCallback((key: string) => setState((s) => ({
    ...s, open: s.open.includes(key) ? s.open.filter((k) => k !== key) : [...s.open, key],
  })), []);
  const ensureOpen = useCallback((keys: string[]) => setState((s) => (
    keys.every((k) => s.open.includes(k)) ? s : { ...s, open: [...s.open, ...keys.filter((k) => !s.open.includes(k))] }
  )), []);

  return (
    <SidebarContext.Provider value={{
      isCollapsed: isDesktop && state.collapsed, isMobileOpen, toggleSidebar, toggleMobileSidebar,
      openKeys: state.open, toggleOpen, ensureOpen,
    }}>
      {children}
    </SidebarContext.Provider>
  );
};
