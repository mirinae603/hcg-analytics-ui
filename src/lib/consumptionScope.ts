// What "consumed" counts on the consumption pages (the strip's "Counts" chip): internal goods issue
// only (the default, today's figures), patient billing (IP and OP) only, or both. It redefines the
// whole page's figures, so it is one chip for the page, kept in the address bar (?counts=billable)
// so a view can be shared; the default leaves the address clean.
//
// Pure (no React, relative imports only): tests/dashboard/consumptionForecasting loads it.

export type CountScope = "nonbillable" | "billable" | "both";

export const COUNT_PARAM = "counts";
/** Internal goods issue only: today's figures, and what other scopes are compared against. */
export const INTERNAL_SCOPE: CountScope = "nonbillable";
export const DEFAULT_SCOPE: CountScope = INTERNAL_SCOPE;

/** Whether a page counting `scope` needs its own internal-only request to compare against: not
 *  when it already counts internal issue only, where that request would be the same one twice. */
export const needsInternalBaseline = (scope: CountScope): boolean => scope !== INTERNAL_SCOPE;

export const SCOPE_OPTIONS: readonly { key: CountScope; label: string }[] = [
  { key: "nonbillable", label: "Internal only" },
  { key: "billable", label: "Billed only" },
  { key: "both", label: "Both" },
];

const isScope = (v: string | null): v is CountScope => SCOPE_OPTIONS.some((o) => o.key === v);

/** The scope in an address-bar query; the default for none or an unknown one. */
export function scopeFromSearch(search: string): CountScope {
  const v = new URLSearchParams(search).get(COUNT_PARAM);
  return isScope(v) ? v : DEFAULT_SCOPE;
}

/** `href` with the scope set (removed for the default). */
export function withScope(href: string, scope: CountScope): URL {
  const url = new URL(href);
  if (scope === DEFAULT_SCOPE) url.searchParams.delete(COUNT_PARAM);
  else url.searchParams.set(COUNT_PARAM, scope);
  return url;
}

/** The scope's name: "Internal only". */
export const scopeLabel = (s: CountScope): string => SCOPE_OPTIONS.find((o) => o.key === s)?.label ?? s;
