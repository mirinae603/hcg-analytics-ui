// The logic of the search filters' typeahead (SearchSelectFilter: Item, Manufacturer, Generic),
// whose options are too many to list (thousands of items) and are asked of the server as the user
// types (/search/options). What is picked stays on top of the panel, ticked, whatever the search
// shows; a pick's name is kept once seen (or asked for by its key, for a pick a link brought), so
// the chip can say it. A value of [] is no filter (every item), as on every other chip.
//
// Pure (no React, relative imports only): the node tests load it.
import type { MultiOption } from "./multiSelect";

/** The wait after the last keystroke before the server is asked, and how many options it sends:
 *  the Spend Brand filter's values. */
export const SEARCH_DEBOUNCE_MS = 220;
export const SEARCH_LIMIT = 20;

/** What is known of each key seen so far: its name and hint. */
export type Labels = ReadonlyMap<string, MultiOption>;

/** A picked key as an option: its known name, else the key itself until the name arrives. */
const optionOf = (key: string, labels: Labels): MultiOption => labels.get(key) ?? { key, label: key };

/** The panel's list: the keys picked first (in the order picked), then the search's results that
 *  are not picked, in the server's order. */
export function mergePicked(picked: readonly string[], labels: Labels, results: readonly MultiOption[]): MultiOption[] {
  const on = new Set(picked);
  return [...picked.map((k) => optionOf(k, labels)), ...results.filter((o) => !on.has(o.key))];
}

/** The chip's words: `allLabel` for no pick, the one pick's name, or "3 <noun>". */
export function chipWords(picked: readonly string[], labels: Labels, noun: string, allLabel: string): string {
  if (!picked.length) return allLabel;
  return picked.length === 1 ? optionOf(picked[0], labels).label : `${picked.length} ${noun}`;
}

/** The picks whose names are not known yet (a link's, before the panel was ever opened). */
export const keysNeedingLabels = (picked: readonly string[], labels: Labels): string[] => picked.filter((k) => !labels.has(k));

/** A key as the server matches it: case and spacing aside (its K.norm_text). */
const normKey = (k: string) => k.replace(/\s+/g, " ").trim().toUpperCase();

/** The picks once the server has named the ones `asked` (`answer`: its options for exactly those
 *  keys, leaving out the keys the data does not hold): `next` is `picked` without the keys it does
 *  not know, each asked key in the server's spelling, in the order picked, once; `dropped` the keys
 *  it does not know, which every request would refuse (a 400 naming them). */
export function reconcilePicks(picked: readonly string[], asked: readonly string[], answer: readonly MultiOption[]): { next: string[]; dropped: string[] } {
  const known = new Map(answer.map((o) => [normKey(o.key), o.key]));
  const wasAsked = new Set(asked);
  const dropped = picked.filter((k) => wasAsked.has(k) && !known.has(normKey(k)));
  const spelt = picked.filter((k) => !dropped.includes(k)).map((k) => (wasAsked.has(k) ? known.get(normKey(k))! : k));
  return { next: [...new Set(spelt)], dropped };
}

/** The notice for picks a link brought that the data no longer holds: short for the strip, and in full. */
export function droppedWords(n: number, noun: string, one: string): { short: string; full: string } {
  const what = n === 1 ? `1 ${one}` : `${n} ${noun}`;
  return { short: `${what} dropped`, full: `${what} from the link ${n === 1 ? "is" : "are"} no longer in the data, so ${n === 1 ? "it was" : "they were"} dropped from the filter.` };
}

/** Whether `key` can be ticked: always when it is already picked (to untick it), otherwise while
 *  fewer than `max` are picked (the backend takes at most that many per filter). */
export const canPick = (picked: readonly string[], key: string, max: number): boolean => picked.includes(key) || picked.length < max;
