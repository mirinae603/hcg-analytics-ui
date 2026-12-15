"use client";
// Draws a chart the assistant produced. How it LOOKS is plotlyTheme's (the app's palette,
// Figtree, plain-word legends, the dashboards' chart craft); this file measures where it is
// drawn and keeps it fitted:
//   - its width decides the narrow layout (labels above the bars, four value ticks);
//   - the reading area it scrolls in (.ai-scroll) caps its height at 60% of that area, so a
//     ten-bar ranking no longer fills the pop-up.
// Both are watched, and the chart is laid out again only when one of them changes its layout;
// otherwise it is simply resized.
import { useEffect, useRef } from "react";
import { chartFont, themed, themedLayout, NARROW_PX, type Figure } from "./plotlyTheme";

// eslint-disable-next-line @typescript-eslint/no-var-requires
const Plotly = typeof window !== "undefined" ? require("plotly.js-dist-min") : null;

export default function PlotlyChart({ figure }: { figure: Figure }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || !Plotly || !figure?.data) return;
    const font = chartFont();
    const data = themed(figure.data, { font, layout: figure.layout });
    /** The reading area's height, from the scroll container the chart sits in. */
    const room = () => (el.closest(".ai-scroll") as HTMLElement | null)?.clientHeight || undefined;
    /** What the layout depends on: narrow or not, and the height cap. */
    const fit = () => ({ narrow: el.clientWidth < NARROW_PX, room: room() });
    let last = fit();

    // No native modebar: the evidence card has its own PNG button.
    const config = { displaylogo: false, responsive: true, displayModeBar: false, staticPlot: false };
    const draw = () => {
      try {
        Plotly.react(el, data, themedLayout(figure, { font, width: el.clientWidth, room: last.room }), config);
      } catch (e) {
        // eslint-disable-next-line no-console
        console.error("Plotly render failed", e);
      }
    };
    draw();

    // `responsive` only listens to the WINDOW. A chart whose column changes width without the
    // window changing (the pop-up to the page, the sessions drawer) kept its old size, so its
    // own box is watched, and the reading area's. One update per frame at most.
    //
    // Plotly refuses to resize a div that is not displayed (the panel closed, the chart's view
    // switched away), and refuses with a REJECTED PROMISE that a try/catch never sees. A
    // hidden, detached or purged div is skipped; a rejection mid-frame is absorbed.
    const update = () => {
      if (!el.isConnected || el.getClientRects().length === 0 || !(el as any)._fullLayout) return;
      const now = fit();
      if (now.narrow !== last.narrow || now.room !== last.room) { last = now; draw(); return; }
      try {
        Promise.resolve(Plotly.Plots.resize(el)).catch(() => undefined);
      } catch { /* purged */ }
    };
    let frame = 0;
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    }) : null;
    ro?.observe(el);
    const area = el.closest(".ai-scroll");
    if (area) ro?.observe(area);
    return () => {
      ro?.disconnect();
      cancelAnimationFrame(frame);
      try { Plotly.purge(el); } catch { /* noop */ }
    };
  }, [figure]);

  return <div ref={ref} className="w-full" />;
}
