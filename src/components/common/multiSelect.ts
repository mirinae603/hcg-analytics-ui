// The logic of the searchable multi-select (MultiSelectFilterWithSearch): searching the list,
// "Select All" over what the search shows (as in HCG's payer list), its three states, the value a
// pick becomes, and the words on the chip. A value of [] means every option: the dashboards send
// no filter for it, so picking every option is the same request as picking none. A filter whose
// pick means more than its options (the Year: a year picked shows its every month, where no year
// shows the latest) passes `emptyMeansAll` false: [] is then nothing picked, and a whole pick
// stays a pick.
//
// Pure (no React, relative imports only): the node tests load it.

export type MultiOption = {
  key: string;
  label: string;
  /** Searched as well, and shown muted after the label (a unit's SAP code). */
  hint?: string;
  /** Shown but cannot be picked; `hint` then says why. */
  disabled?: boolean;
};

/** The list is searchable from this many options up. */
export const SEARCH_FROM = 8;

/** The options whose label, key or hint holds `query` (case and surrounding spaces aside). */
export function filterOptions(options: readonly MultiOption[], query: string): MultiOption[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...options];
  return options.filter((o) => [o.label, o.key, o.hint ?? ""].some((s) => s.toLowerCase().includes(q)));
}

const pickable = (visible: readonly MultiOption[]) => visible.filter((o) => !o.disabled).map((o) => o.key);

/** "Select All" acts on the options the search shows: all of them picked unpicks them, otherwise
 *  it picks them; options out of view keep their state. */
export function toggleAllVisible(selected: readonly string[], visible: readonly MultiOption[]): string[] {
  const keys = pickable(visible);
  const on = new Set(selected);
  if (keys.length && keys.every((k) => on.has(k))) return selected.filter((k) => !keys.includes(k));
  return [...selected, ...keys.filter((k) => !on.has(k))];
}

/** One option picked or unpicked. */
export function toggleOne(selected: readonly string[], key: string): string[] {
  return selected.includes(key) ? selected.filter((k) => k !== key) : [...selected, key];
}

/** The "Select All" box over the options the search shows: checked, mixed or empty. */
export function selectAllState(selected: readonly string[], visible: readonly MultiOption[]): "all" | "some" | "none" {
  const keys = pickable(visible);
  const n = keys.filter((k) => selected.includes(k)).length;
  return n === 0 ? "none" : n === keys.length ? "all" : "some";
}

/** A pick as the filter's value: the options' order, unknown and disabled keys dropped, and []
 *  when every option that can be picked is (no filter), unless `emptyMeansAll` is false. */
export function normalise(selected: readonly string[], options: readonly MultiOption[], emptyMeansAll = true): string[] {
  const keys = pickable(options);
  const kept = keys.filter((k) => selected.includes(k));
  return emptyMeansAll && kept.length === keys.length ? [] : kept;
}

const sameKeys = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((k, i) => k === b[i]);

/** What closing the panel commits: the draft as the filter's value, or null when there is nothing
 *  to commit: nothing picked where [] means every option (it cannot be applied), or the same keys
 *  as the value in any order (a page may hold them in another order than the options', and a
 *  close that changes nothing must not reach the page, which may reset other filters on change). */
export function committed(draft: readonly string[], value: readonly string[], options: readonly MultiOption[],
  emptyMeansAll = true): string[] | null {
  if (!draft.length && emptyMeansAll) return null;
  const next = normalise(draft, options, emptyMeansAll);
  return sameKeys(next, normalise(value, options, emptyMeansAll)) ? null : next;
}

/** What the panel opens with: the value's keys, or every option for [] when [] means every
 *  option. */
export const draftOf = (value: readonly string[], options: readonly MultiOption[], emptyMeansAll = true): string[] =>
  (value.length || !emptyMeansAll ? [...value] : pickable(options));

/** A ready-made pick offered above the list ("Overall MNC products" = every MNC list group). */
export type MultiPreset = { key: string; label: string; keys: readonly string[] };

/** The draft a preset sets: its keys that can be picked, in the options' order. */
export const applyPreset = (preset: MultiPreset, options: readonly MultiOption[]): string[] =>
  pickable(options).filter((k) => preset.keys.includes(k));

/** Whether the draft is exactly the preset's pick (its button then shows pressed). */
export const isPreset = (draft: readonly string[], preset: MultiPreset, options: readonly MultiOption[]): boolean =>
  sameKeys(normalise(draft, options, false), applyPreset(preset, options));

/** The chip's words for a value: `allLabel` for every option, the one option's label, or
 *  "3 units". */
export function chipText(value: readonly string[], options: readonly MultiOption[], allLabel: string, noun: string): string {
  if (!value.length) return allLabel;
  if (value.length === 1) return options.find((o) => o.key === value[0])?.label ?? value[0];
  return `${value.length} ${noun}`;
}
