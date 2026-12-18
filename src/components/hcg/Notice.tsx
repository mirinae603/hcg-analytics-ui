"use client";
// The one notice for what is not a figure (DESIGN.md "Empty, loading and error states"):
//   empty        — nothing in this selection: names what is missing and the next step;
//   error        — a load failed: what happened in plain words, Try again, and a collapsed
//                  "Details for the data team" with the reference (never shown to leadership first);
//   unpublished  — the data is not built yet: when it comes, never a command line;
//   info         — anything else worth a line;
//   watch        — something is missing or unchecked, but what is shown stands (an AI answer
//                  whose chart could not be drawn).
// The filter row stays on screen above it, and a panel fails alone. statusNotice (./notice) turns
// an HTTP status into the words; EmptyState and ErrorState are the two common uses.
import React from "react";
import { TbAlertTriangle, TbClockHour4, TbInfoCircle, TbSearch } from "react-icons/tb";
import type { IconType } from "react-icons";
import Button from "./Button";
import { statusNotice, type NoticeKind } from "./notice";

export type { NoticeKind };

const LOOK: Record<NoticeKind, { box: string; icon: IconType; iconClass: string }> = {
  empty: { box: "bg-surface-sunk border border-rule", icon: TbSearch, iconClass: "text-sub" },
  info: { box: "bg-surface-sunk border border-rule", icon: TbInfoCircle, iconClass: "text-sub" },
  unpublished: { box: "bg-surface-tint border border-rule", icon: TbClockHour4, iconClass: "text-sub" },
  error: { box: "bg-bad-tint border border-bad", icon: TbAlertTriangle, iconClass: "text-bad-ink" },
  watch: { box: "bg-watch-tint border border-watch", icon: TbAlertTriangle, iconClass: "text-watch-ink" },
};

export default function Notice({ kind = "info", title, children, onRetry, details, className = "" }: {
  kind?: NoticeKind;
  title: string;
  /** The next step, or what happened in more words. */
  children?: React.ReactNode;
  /** Shows Try again. */
  onRetry?: () => void;
  /** For the data team: the server's words, a reference. Collapsed under its own summary. */
  details?: React.ReactNode;
  className?: string;
}) {
  const look = LOOK[kind];
  const Icon = look.icon;
  return (
    <div role={kind === "error" ? "alert" : undefined}
      className={`flex gap-3 rounded-card p-4 text-ink ${look.box} ${className}`}>
      <Icon size={18} aria-hidden="true" className={`mt-px flex-shrink-0 ${look.iconClass}`} />
      <div className="min-w-0 flex-1">
        <p className="text-body font-semibold [text-wrap:balance]">{title}</p>
        {children && <div className="mt-1 max-w-prose text-body text-ink-2 [text-wrap:pretty]">{children}</div>}
        {onRetry && <Button variant="secondary" size="sm" onClick={onRetry} className="mt-3">Try again</Button>}
        {details && (
          <details className="mt-3 text-meta text-sub">
            <summary className="w-fit cursor-pointer rounded-mark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">Details for the data team</summary>
            <div className="mt-1.5 break-words">{details}</div>
          </details>
        )}
      </div>
    </div>
  );
}

/** Nothing in this selection: `title` names what is missing, `children` the next step. */
export function EmptyState({ title, children, className }: { title: string; children?: React.ReactNode; className?: string }) {
  return <Notice kind="empty" title={title} className={className}>{children}</Notice>;
}

/** A failed load of `what` ("revenue and margin"): the words for its status, Try again, and the
 *  server's message under Details. */
export function ErrorState({ what, status, message, onRetry, children, className }: {
  what: string;
  status?: number | null;
  message?: string | null;
  onRetry?: () => void;
  children?: React.ReactNode;
  className?: string;
}) {
  const { kind, title } = statusNotice(status, what);
  const details = message || status ? [status ? `HTTP ${status}` : null, message].filter(Boolean).join(" · ") : undefined;
  return <Notice kind={kind} title={title} onRetry={onRetry} details={details} className={className}>{children}</Notice>;
}
