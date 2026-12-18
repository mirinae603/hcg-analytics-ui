"use client";
// One request's state for a page or a panel: loading, then ready with the data or an error with
// what failed, and retry() to ask again. It checks the answer's status (a 500 is an error, not
// data), drops an answer that arrives after the inputs changed, and aborts on unmount. The error
// carries the status for the Notice's words (components/hcg/Notice ErrorState).
import { useCallback, useEffect, useState } from "react";

export type FetchError = { status: number | null; message: string };
export type FetchState<T> =
  | { status: "loading"; data: null; error: null; retry: () => void }
  | { status: "ready"; data: T; error: null; retry: () => void }
  | { status: "error"; data: null; error: FetchError; retry: () => void };

/** The message a failed answer carries: FastAPI's `detail`, else the status line. */
export async function failureOf(res: Response): Promise<FetchError> {
  let message = `HTTP ${res.status}`;
  try {
    const body = await res.json();
    if (typeof body?.detail === "string") message = body.detail;
  } catch { /* not JSON */ }
  return { status: res.status, message };
}

/** Fetches `url` as JSON (nothing while it is null) and again whenever it changes. */
export function useFetchState<T>(url: string | null, init?: RequestInit): FetchState<T> {
  const [attempt, setAttempt] = useState(0);
  const [s, setS] = useState<{ status: "loading" | "ready" | "error"; data: T | null; error: FetchError | null }>({ status: "loading", data: null, error: null });
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const initKey = init ? JSON.stringify(init) : "";

  useEffect(() => {
    if (url == null) return;
    const ctrl = new AbortController();
    setS({ status: "loading", data: null, error: null });
    fetch(url, { ...(initKey ? (JSON.parse(initKey) as RequestInit) : {}), signal: ctrl.signal })
      .then(async (res) => {
        if (!res.ok) throw await failureOf(res);
        return (await res.json()) as T;
      })
      .then((data) => { if (!ctrl.signal.aborted) setS({ status: "ready", data, error: null }); })
      .catch((e: unknown) => {
        if (ctrl.signal.aborted) return;
        const error: FetchError = e && typeof e === "object" && "status" in e
          ? (e as FetchError)
          : { status: null, message: e instanceof Error ? e.message : "The request failed" };
        setS({ status: "error", data: null, error });
      });
    return () => ctrl.abort();
  }, [url, initKey, attempt]);

  return { ...s, retry } as FetchState<T>;
}
