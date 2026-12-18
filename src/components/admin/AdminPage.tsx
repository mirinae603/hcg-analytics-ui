"use client";
// Admin: account approvals. Reachable only by role="admin"; anyone else is sent to Home (the
// backend enforces this on every /admin/* endpoint, require_admin; this only keeps a non-admin off
// a dead page). On KpiShell like every detail page: the menu's name "Admin" as its <h1>, no filter
// strip and no hospital picker (no figure here moves with a hospital). Two cards: the sign-ups
// waiting, each with Reject and Approve, and every account with its role and status as a badge.
// A failed load says so with Try again; the result of an action is said above the cards.
import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { TbCircleCheck, TbClockHour4, TbRefresh, TbUserCheck, TbUserX, TbX } from "react-icons/tb";
import { useAuth } from "@/hooks/useAuth";
import { apiFetch, ApiError } from "@/utils/api";
import KpiShell from "@/components/hcg/KpiShell";
import Badge from "@/components/hcg/Badge";
import Button from "@/components/hcg/Button";
import Notice, { EmptyState } from "@/components/hcg/Notice";
import { Card, Head } from "@/components/portfolio/ledger/kit";
import { DataTable, type Col } from "@/components/portfolio/spend/DataTable";
import { initialsOf } from "@/components/header/initials";
import { PAGE_NAMES } from "@/lib/appName";
import { STATUS_BADGE, actionDone, fullName, roleWord, type AdminUser } from "./accounts";

const TITLE = PAGE_NAMES.admin;
const ABOUT = "Approve or reject new sign-ups, and review everyone with access. An approved account can sign in at once; a rejected one cannot. The server checks that you are an admin on every request.";

type Feedback = { kind: "done" | "failed"; text: string } | null;

const USER_COLS: Col<AdminUser>[] = [
  { label: "Name", render: fullName, align: "left" },
  { label: "Email", render: (u) => u.email, align: "left" },
  { label: "Role", render: (u) => <Badge>{roleWord(u)}</Badge>, align: "left" },
  { label: "Status", render: (u) => <StatusBadge u={u} />, align: "left" },
];

function StatusBadge({ u }: { u: AdminUser }) {
  const b = STATUS_BADGE[u.status];
  return <Badge tone={b.tone}>{b.word}</Badge>;
}

/** Rows of the skeleton in a card's place while the accounts load. */
function RowsSkeleton({ rows }: { rows: number }) {
  return (
    <div aria-hidden="true" className="flex flex-col gap-2">
      {Array.from({ length: rows }, (_, i) => <div key={i} className="h-10 rounded-control bg-skeleton motion-safe:animate-pulse" />)}
    </div>
  );
}

function PendingRow({ u, busy, onAct }: { u: AdminUser; busy: boolean; onAct: (action: "approve" | "reject") => void }) {
  return (
    <li className="flex flex-wrap items-center gap-3 border-b border-line py-3 last:border-b-0">
      <span aria-hidden="true" className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-primary text-meta font-semibold text-surface">
        {initialsOf(u)}
      </span>
      {/* Room for the name and email; on a phone the buttons wrap under them instead. */}
      <div className="min-w-[10rem] flex-1">
        <p className="truncate text-body-sm font-semibold text-ink">{fullName(u)}</p>
        <p className="truncate text-meta text-sub">{u.email}</p>
      </div>
      <div className="flex flex-shrink-0 items-center gap-2">
        <Button variant="secondary" size="sm" disabled={busy} onClick={() => onAct("reject")} aria-label={`Reject ${fullName(u)}`}
          icon={<TbUserX size={16} aria-hidden="true" />}>Reject</Button>
        <Button variant="primary" size="sm" disabled={busy} onClick={() => onAct("approve")} aria-label={`Approve ${fullName(u)}`}
          icon={<TbUserCheck size={16} aria-hidden="true" />}>{busy ? "Working…" : "Approve"}</Button>
      </div>
    </li>
  );
}

export default function AdminPage() {
  const { isLoggedIn, isChecking, isAdmin } = useAuth();
  const router = useRouter();

  const [pending, setPending] = useState<AdminUser[] | null>(null);
  const [allUsers, setAllUsers] = useState<AdminUser[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busyEmail, setBusyEmail] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback>(null);

  // Send non-admins away, once the auth check has settled, so a still-loading page never flashes
  // a redirect for a real admin.
  useEffect(() => {
    if (isChecking) return;
    if (!isLoggedIn || !isAdmin) router.replace("/");
  }, [isChecking, isLoggedIn, isAdmin, router]);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const [pendingRes, usersRes] = await Promise.all([
        apiFetch<{ users: AdminUser[] }>("/admin/pending-users"),
        apiFetch<{ users: AdminUser[] }>("/admin/users"),
      ]);
      setPending(pendingRes.users || []);
      setAllUsers(usersRes.users || []);
    } catch (e) {
      setLoadError(e instanceof ApiError ? e.message : "The accounts didn't load.");
    }
  }, []);

  useEffect(() => {
    if (!isChecking && isLoggedIn && isAdmin) load();
  }, [isChecking, isLoggedIn, isAdmin, load]);

  useEffect(() => {
    if (!feedback) return;
    const t = setTimeout(() => setFeedback(null), 4500);
    return () => clearTimeout(t);
  }, [feedback]);

  const act = async (user: AdminUser, action: "approve" | "reject") => {
    setBusyEmail(user.email);
    setFeedback(null);
    try {
      await apiFetch("/admin/approve-user", {
        method: "POST",
        body: JSON.stringify({ email: user.email, action }),
      });
      setFeedback({ kind: "done", text: actionDone(user, action) });
      await load();
    } catch (e) {
      setFeedback({ kind: "failed", text: e instanceof ApiError ? e.message : "That action didn't go through. Try again." });
    } finally {
      setBusyEmail(null);
    }
  };

  const ready = !isChecking && isLoggedIn && isAdmin;
  const waiting = pending?.length ?? 0;
  return (
    <KpiShell title={TITLE} about={ABOUT} hospital={false}>
      {feedback && (feedback.kind === "done" ? (
        <div role="status" className="flex items-center gap-3 rounded-card border border-line bg-good-tint p-4 text-body text-ink">
          <TbCircleCheck size={18} aria-hidden="true" className="flex-shrink-0 text-good" />
          <p className="min-w-0 flex-1">{feedback.text}</p>
          <Button variant="icon" aria-label="Dismiss" onClick={() => setFeedback(null)} icon={<TbX size={16} aria-hidden="true" />} />
        </div>
      ) : (
        <Notice kind="error" title="That didn't go through">{feedback.text}</Notice>
      ))}

      {loadError && <Notice kind="error" title="Couldn't load the accounts" onRetry={load} details={loadError} />}

      <Card>
        <Head label="Pending approvals"
          badge={
            <span className="inline-flex items-center gap-2">
              {waiting > 0 && <Badge tone="watch" icon={<TbClockHour4 size={12} aria-hidden="true" />}>{waiting} waiting</Badge>}
              <Button variant="icon" aria-label="Refresh the accounts" onClick={load} disabled={!ready}
                icon={<TbRefresh size={18} aria-hidden="true" />} />
            </span>
          } />
        {!ready || pending === null ? (
          loadError ? null : <RowsSkeleton rows={2} />
        ) : pending.length === 0 ? (
          <EmptyState title="No accounts are waiting">New sign-ups show up here for you to approve or reject.</EmptyState>
        ) : (
          <ul aria-label="Accounts waiting for approval">
            {pending.map((u) => <PendingRow key={u.email} u={u} busy={busyEmail === u.email} onAct={(a) => act(u, a)} />)}
          </ul>
        )}
      </Card>

      <Card>
        <Head label="All accounts" badge={allUsers ? `${allUsers.length} ${allUsers.length === 1 ? "account" : "accounts"}` : undefined} />
        {!ready || allUsers === null ? (
          loadError ? null : <RowsSkeleton rows={4} />
        ) : (
          <DataTable rows={allUsers} rowKey={(u) => u.email} cols={USER_COLS} caption="Every account with access" download={false} minWidth={480}
            empty="No accounts yet." />
        )}
      </Card>
    </KpiShell>
  );
}
