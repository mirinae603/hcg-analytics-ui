// How the AI chat's page context cleans what it sends (AiChatContext's cleanPageContext): every
// string to a short plain line, and every list as whole parts. The backend keeps only fixed values
// (app/ai/page_context.py normalise checks each part and drops a list with a bad one), so nothing
// may reach it cut mid-code or mid-name: a cut code drops the whole list, and a cut name passes
// its check as a name the data does not hold.
//
// Pure (relative imports only): the node tests load it.

export const CTX_BAD = /[^A-Za-z0-9 ()&·,.:\/_+-]/g;
/** Manufacturer and generic names may carry a % and an apostrophe (DR.REDDY'S), as the backend's
 *  name check allows (page_context _SEARCH_NAME). */
export const CTX_BAD_NAMES = /[^A-Za-z0-9 ()&·,.:\/_+%'-]/g;
/** A list's characters at most: the 50 item codes a search filter takes fit whole. */
export const CTX_LIST_MAX = 400;
/** A list's parts at most: the backend's _LIST_MAX, which covers the 50 search picks. */
export const CTX_LIST_PARTS = 50;
/** One name at most, as the backend's name check (a longer one is left out, never cut). */
export const CTX_NAME_MAX = 80;

/** `v` as one plain line of at most `max` characters: dashes plain, any space (a non-breaking one
 *  too) one space, other characters `bad` names replaced; `span` words a month span "Jun-26 to
 *  Aug-26". An apostrophe stays in a name and goes elsewhere. */
export function ctxText(v: unknown, max: number, span = false, bad: RegExp = CTX_BAD): string | undefined {
  if (typeof v !== "string") return undefined;
  // a month span reads "Jun-26 to Aug-26"; anywhere else a dash stays a dash
  const t = span ? v.replace(/\s+[–—]\s+/g, " to ") : v;
  const quote = bad === CTX_BAD_NAMES ? "'" : "";
  const s = t.replace(/[–—]/g, "-").replace(/['’]/g, quote).replace(/\s/g, " ").replace(bad, " ")
    .replace(/ +/g, " ").trim().slice(0, max).trim();
  return s || undefined;
}

/** A `sep` list as whole cleaned parts, once each: at most CTX_LIST_PARTS within CTX_LIST_MAX
 *  characters, then "+N" for the N parts left out (a name over CTX_NAME_MAX among them), which the
 *  backend says as "and N more" so the AI never reads a partial list as the whole filter. */
export function ctxList(v: unknown, sep: string, bad: RegExp = CTX_BAD): string | undefined {
  if (typeof v !== "string") return undefined;
  const parts = [...new Set(v.split(sep).map((x) => ctxText(x, Infinity, false, bad)).filter((x): x is string => !!x))];
  const kept: string[] = [];
  for (const x of parts) {
    if (kept.length === CTX_LIST_PARTS || [...kept, x].join(sep).length > CTX_LIST_MAX) break;
    if (x.length <= CTX_NAME_MAX) kept.push(x);
  }
  if (!kept.length) return undefined;
  const more = parts.length - kept.length;
  return more ? [...kept, `+${more}`].join(sep) : kept.join(sep);
}
