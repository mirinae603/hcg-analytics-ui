"use client";

import AppHeader from "@/layout/AppHeader";
import AppSidebar from "@/layout/AppSidebar";
import Backdrop from "@/layout/Backdrop";
import React from "react";
import { useAuth } from "@/hooks/useAuth";
import { AiChatProvider } from "@/context/AiChatContext";
import AiFloater from "@/components/ai/AiFloater";

/** While the session is checked: the shell's own shapes (the white menu and its rule, the header's
 *  rule, the white page), so the page arrives into its frame instead of after a bare spinner. */
function ShellSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading" className="min-h-screen bg-surface">
      <div aria-hidden="true" className="fixed inset-y-0 left-0 hidden w-[var(--sidebar-w,272px)] border-r border-rule bg-surface lg:block" />
      <div aria-hidden="true" className="lg:ml-[var(--sidebar-w,272px)]">
        <div className="h-[53px] border-b border-rule bg-surface" />
        <div className="space-y-3 px-4 py-3 md:px-6">
          <div className="h-[52px] w-64 max-w-full rounded-control bg-skeleton motion-safe:animate-pulse" />
          <div className="h-72 rounded-card bg-skeleton motion-safe:animate-pulse" />
        </div>
      </div>
    </div>
  );
}

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // The main menu is open (272px) or collapsed to an icon rail (72px) on a desktop; SidebarContext
  // publishes its width as --sidebar-w, so the page moves with it. Below lg the menu is
  // off-canvas and the page keeps the whole width.
  const mainContentMargin = "lg:ml-[var(--sidebar-w,272px)]";

  // Gate every dashboard route — redirect to /signin when there is no valid session.
  const { isLoggedIn, isChecking } = useAuth();
  if (isChecking || !isLoggedIn) return <ShellSkeleton />;

  return (
    <AiChatProvider>
      {/* The first stop for the keyboard: past the menu's rows to the page. */}
      <a href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[80] focus:rounded-control focus:bg-primary focus:px-3 focus:py-2 focus:text-body-sm focus:font-semibold focus:text-surface focus:outline-2 focus:outline-offset-2 focus:outline-accent">
        Skip to content
      </a>
      <div className="min-h-screen xl:flex">
        {/* Sidebar and Backdrop */}
        <AppSidebar />
        <Backdrop />
        {/* Main Content Area */}
        <div
          className={`flex-1 min-w-0 transition-[margin-left] duration-300 ease-in-out motion-reduce:transition-none ${mainContentMargin}`}
        >
          {/* Header */}
          <AppHeader />
          {/* Page Content. Every page is a frame (PageFrame, a shell, or the AI Analyst's own
              full-bleed one, all marked data-page-frame) that paints its own canvas and padding, so
              <main> drops its padding around it. No width cap: each frame sets its own, so no cool
              band shows beside a page on a wide screen. */}
          <main id="main" tabIndex={-1} className="p-4 outline-none md:p-6 has-[>[data-page-frame]]:p-0">{children}</main>
        </div>
      </div>
      {/* Floating AI Analyst — present on every admin page, shares the /ai conversation */}
      <AiFloater />
    </AiChatProvider>
  );
}
