// What a failed request says, by its HTTP status: the words a Notice shows (taken from the IP & OP
// Revenue page's mapping, which said them first). A status the server did not send (a network
// failure) is the generic error. tests/dashboard/notice checks it.

export type NoticeKind = "empty" | "error" | "unpublished" | "info" | "watch";

const upper = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
/** `what` without its leading "the", "these" or "this": callers name it for "Couldn't load the
 *  stock value", and the empty title reads "No stock value for this selection". */
const bare = (s: string) => s.replace(/^(?:the|these|this)\s+/i, "");

/** The kind and title of the Notice for a failure loading `what` ("revenue and margin"). */
export function statusNotice(status: number | null | undefined, what: string): { kind: NoticeKind; title: string } {
  switch (status) {
    case 400: return { kind: "error", title: "That selection can't be shown" };
    case 401: return { kind: "error", title: "Your session has ended. Sign in again to see this." };
    case 403: return { kind: "error", title: "Your account can't open this" };
    case 404: return { kind: "empty", title: `No ${bare(what)} for this selection` };
    case 503: return { kind: "unpublished", title: `${upper(what)} hasn't been published yet` };
    default: return { kind: "error", title: `Couldn't load ${what}` };
  }
}

/** The line every "not published yet" notice ends on: when the data comes, never a command. */
export function unpublishedLine(lastPublished?: string | null): string {
  return `The data team publishes this after the monthly upload.${lastPublished ? ` Last published: ${lastPublished}.` : ""}`;
}
