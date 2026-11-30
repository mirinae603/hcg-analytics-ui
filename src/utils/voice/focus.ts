// Where the keyboard is, and where it goes, around a hands-free conversation. The bar and
// Talk replace each other on screen, so the button the user just pressed is always the one
// that disappears; without these rules focus falls to the page body and a keyboard or
// screen-reader user is sent back to the top of the page.
//
// Plain rules over whatever the browser reports (document.activeElement, the chat's root,
// where the last click landed), so they are tested under Node (tests/voice/focus.test.mjs).

/** The one thing these rules ask of the chat's root element. */
export type FocusScope = { contains(node: unknown): boolean };

/** Focus has gone nowhere in particular: onto the page body, which is where it falls when
 *  the focused control is removed. Then it is ours to place; anywhere else, the user put it. */
export function focusLost(active: unknown, body: unknown): boolean {
  return active == null || active === body;
}

/** Esc ends the conversation only when it was meant for the chat: focus is inside the chat,
 *  or focus is lost and the user's last click or tap was in the chat. Focus also sits on the
 *  page body after a click on something that cannot take it (a chart slice that pins a drill
 *  panel, a table row that opens a drawer; on Safari, any button), and that Esc closes the
 *  panel or drawer and nothing else. Esc in a dashboard filter or tooltip likewise closes
 *  only that, and a key another handler already used (the @ menu) is left alone. */
export function escEndsConversation(
  e: { key: string; defaultPrevented: boolean },
  active: unknown,
  root: FocusScope | null,
  body: unknown,
  lastPressInChat: boolean,
): boolean {
  if (e.key !== "Escape" || e.defaultPrevented) return false;
  if (focusLost(active, body)) return lastPressInChat;
  return !!root?.contains(active);
}

/** Where focus goes when a conversation ends: Talk, to start the next one, when it is on
 *  screen and can be pressed; otherwise the composer, but only with a mouse or trackpad,
 *  because on a phone focusing it pops the keyboard over the answer (as when an answer
 *  finishes). null: leave it. */
export function focusAfterConversation(o: { talkShown: boolean; talkEnabled: boolean; hoverPointer: boolean }): "talk" | "composer" | null {
  if (o.talkShown && o.talkEnabled) return "talk";
  return o.hoverPointer ? "composer" : null;
}
