"use client";
// The months each data source covers, and the stock count's date, read from the backend
// (GET /meta/windows) so no page writes "6 months" or "31 May 2026" in. A new stock count, or a
// new month of data, then changes every label on the next load with no code change.
//
// One request per page load, shared by every component that asks: the windows only move when the
// data is rebuilt. While it loads, or if it fails, useWindows() gives null and the helpers below
// give "" — a caller leaves the window out of its sentence rather than guess one. The words
// (types, month labels) are lib/windows, re-exported here.
import { useEffect, useState } from "react";
import { apiFetch } from "@/utils/api";
import type { Windows } from "./windows";

export * from "./windows";

let pending: Promise<Windows> | null = null;
let loaded: Windows | null = null;

function load(): Promise<Windows> {
  if (!pending) {
    pending = apiFetch<Windows>("/meta/windows")
      .then((d) => { loaded = d; return d; })
      .catch((e) => { pending = null; throw e; });   // a later mount tries again
  }
  return pending;
}

/** The data windows, and whether the request failed (`retry` asks again). */
export type WindowsLoad = { windows: Windows | null; failed: boolean; retry: () => void };

export function useWindowsLoad(): WindowsLoad {
  const [w, setW] = useState<Windows | null>(loaded);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    // The shared request can land between this component's render (which read `loaded` as null)
    // and this effect: take the answer then, or the component would keep null until it remounts.
    // React skips the update when the render already had it.
    if (loaded) { setW(loaded); return; }
    let live = true;
    setFailed(false);
    load().then((d) => { if (live) setW(d); }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [attempt]);
  return { windows: w, failed, retry: () => setAttempt((n) => n + 1) };
}

/** The data windows, or null while loading / on error (the labels then stay ""). */
export function useWindows(): Windows | null {
  return useWindowsLoad().windows;
}
