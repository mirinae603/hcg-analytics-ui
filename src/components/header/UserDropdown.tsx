"use client";
// The signed-in user's menu at the header's right end: their initials on a charcoal disc (never a
// photo), opening their name and email and Sign out (the app's one Sign out). Esc or a click
// outside closes it and gives the focus back to the disc.
import React, { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { TbLogout2 } from "react-icons/tb";
import { useAuth } from "@/hooks/useAuth";
import { getUser, type StoredUser } from "@/utils/auth";
import { initialsOf } from "./initials";

export default function UserDropdown() {
  const router = useRouter();
  const { logout } = useAuth();
  const menuId = useId();
  const [open, setOpen] = useState(false);
  // Read after mount: the static page is rendered without a session.
  const [user, setUser] = useState<StoredUser | null>(null);
  useEffect(() => { setUser(getUser()); }, []);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const name = user ? `${user.firstName} ${user.lastName}`.trim() || user.email : "Account";

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); button.current?.focus(); } };
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("pointerdown", onDown); window.removeEventListener("keydown", onKey); };
  }, [open]);

  const signOut = () => {
    try { localStorage.removeItem("user"); } catch { /* storage blocked */ }
    logout?.();
    setOpen(false);
    router.push("/signin");
  };

  return (
    <div ref={box} className="relative flex-shrink-0">
      <button ref={button} type="button" onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open} aria-controls={open ? menuId : undefined}
        aria-label={`${name}: account menu`}
        className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-meta font-semibold text-surface transition-colors duration-[120ms] ease-hcg hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
        {initialsOf(user) || <span aria-hidden="true">·</span>}
      </button>
      {open && (
        <div id={menuId} role="menu" aria-label="Account"
          className="absolute right-0 top-full z-[70] mt-2 w-64 rounded-control border border-rule bg-surface p-2 shadow-overlay">
          <div className="px-2.5 pb-2 pt-1.5">
            <p className="truncate text-body-sm font-semibold text-ink">{name}</p>
            {user?.email && <p className="truncate text-meta text-sub">{user.email}</p>}
          </div>
          <button type="button" role="menuitem" onClick={signOut}
            className="flex h-8 w-full items-center gap-2.5 rounded-mark border-t border-line px-2.5 text-left text-body-sm text-ink hover:bg-surface-tint focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent">
            <TbLogout2 size={18} aria-hidden="true" className="text-sub" />
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}
