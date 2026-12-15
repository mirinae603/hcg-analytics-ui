// What the replenishment figures share between the Forecasting landing and the Replenishment &
// Aging Risk page (v10 slice 4d): each priority band's colour, and stock cover in words.
import { PLAIN, URGENCY } from "@/components/portfolio/analyticsColors";

/** Urgency by band (analyticsColors URGENCY): band 1 is already out (act on it, coral's strong
 *  step), band 5 a planned top-up (plain stone). */
export const BAND_COL: Record<number, string> = { 1: URGENCY.now, 2: URGENCY.soon, 3: URGENCY.watch, 4: URGENCY.fine, 5: PLAIN };

/** How long stock lasts in words: "12 days left", "1.4 months", "no demand". */
export const cover = (m: number) => (m >= 999 ? "no demand" : m < 1 ? `${Math.round(m * 30)} days left` : `${m.toFixed(1)} months`);
