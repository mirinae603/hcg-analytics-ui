// Home's words about the data, from GET /meta/windows: how many hospitals and which months each
// source holds, said on the page bar and in its (i), and the spans the cards print as their
// figures' periods (home/figures). A fact is left out while the windows load, or when its source
// is not built, rather than shown as a guess.
//
// Pure (no React): tests/dashboard/homeFacts checks it.
import { monthLabel, windowLabel, type Window, type WindowKey, type Windows } from "@/lib/windows";

/** A source's months, short: "Jun–Aug 2026", "Dec 2025 – Aug 2026", "Aug 2026"; null when the
 *  source is not built (or the windows have not loaded). */
export function spanText(w: Pick<Window, "from" | "to"> | null | undefined): string | null {
  if (!w) return null;
  const [a, b] = [monthLabel(w.from), monthLabel(w.to)];
  if (w.from === w.to) return a;
  const [am, ay] = a.split(" "), [bm, by] = b.split(" ");
  return ay === by ? `${am}–${bm} ${by}` : `${a} – ${b}`;
}

/** Every source together: the first month any of them holds to the last. */
export function overallSpan(w: Windows | null): Pick<Window, "from" | "to"> | null {
  const all = w ? Object.values(w.windows).filter((x): x is Window => !!x) : [];
  if (!all.length) return null;
  return { from: all.map((x) => x.from).sort()[0], to: all.map((x) => x.to).sort().reverse()[0] };
}

/** The sources a reader knows by name, in the order the (i) lists them. */
const SOURCE_NAMES: Partial<Record<WindowKey, string>> = {
  sales: "HIS pharmacy sales", purchases: "Purchases (prices)", grn: "Goods receipts", po: "Purchase orders",
  consumption: "Internal consumption", legacy_sales: "Billed sales (older tables)",
};

/** Each built source's window in words, for the (i): "HIS pharmacy sales: Jun 2026 – Aug 2026, 3 months". */
export function sourceLines(w: Windows | null): string[] {
  if (!w) return [];
  return (Object.keys(SOURCE_NAMES) as WindowKey[])
    .filter((k) => w.windows[k])
    .map((k) => `${SOURCE_NAMES[k]}: ${windowLabel(w.windows[k])}`);
}

/** The page bar's facts before "data as of": "6 hospitals", "live data Dec 2025 – Aug 2026". */
export function barFacts(w: Windows | null, hospitals: number | null): string[] {
  const span = spanText(overallSpan(w));
  return [hospitals != null ? `${hospitals} ${hospitals === 1 ? "hospital" : "hospitals"}` : null, span ? `live data ${span}` : null]
    .filter((x): x is string => x != null);
}
