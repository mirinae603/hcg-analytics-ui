// The keyboard model of a row of choices where one stop is in the Tab order (WAI-ARIA "roving
// tabindex"): tabs (Tabs), a segmented control (Segmented) and the Value ↔ Quantity switch. The
// arrow keys move to the next or previous choice and wrap round; Home and End go to the ends.
// tests/dashboard/segmented checks it.

const STEP: Readonly<Record<string, number>> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

/** The index `key` moves to from `i` among `n` choices, or null for a key that does not move. */
export function rovingIndex(key: string, i: number, n: number): number | null {
  if (n <= 0) return null;
  const step = STEP[key];
  if (step != null) return (((i + step) % n) + n) % n;
  if (key === "Home") return 0;
  if (key === "End") return n - 1;
  return null;
}
