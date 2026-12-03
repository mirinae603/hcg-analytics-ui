"use client";
// One headline figure with its inpatient and outpatient parts side by side: the Consumption tab's
// status cards and the MNC products tab's measure cards. The figure prints short (lakhs, or units
// on the quantity view), each part's exact figure in its title; a thin bar under it shows IP and
// OP as parts of the figure (TEAL / OCHRE, the Revenue page's patient-type hues). The card is a
// button that opens its details.
import React from "react";
import { CARD, INK, SUB, LINE, TRACK, SH_CARD, SEL_BG } from "@/components/portfolio/ledger/kit";
import { pct } from "@/components/portfolio/ledger/format";
import { Swatch } from "./parts";
import type { Measure } from "./measure";
import { IP_COL, OP_COL } from "../margin/shared";

export default function SplitFigure({ label, color, hatched, all, ip, op, m, note, share, strong, onOpen, opens }: {
  label: string;
  /** The series hue the figure is drawn in elsewhere on the tab (its legend key); none for a total. */
  color?: string;
  hatched?: boolean;
  all: number;
  ip: number;
  op: number;
  m: Measure;
  /** A small line under the parts ("HCG to confirm which reading"). */
  note?: string | null;
  /** The figure's share of the whole, said after the parts. */
  share?: { pct: number | null; of: string };
  /** The total card: on the selection wash. */
  strong?: boolean;
  onOpen?: () => void;
  /** What opening it shows, for its accessible name. */
  opens?: string;
}) {
  const whole = ip + op;
  const ipShare = whole > 0 ? (ip / whole) * 100 : 0;
  const body = (
    <>
      <span className="flex items-center gap-1.5 min-w-0">
        {color && <Swatch color={color} hatched={hatched} />}
        <span className="text-[11px] font-semibold uppercase truncate" style={{ color: SUB, letterSpacing: ".06em" }}>{label}</span>
      </span>
      <span className="block text-[24px] font-semibold tabular-nums mt-2 leading-none" title={m.exact(all)} style={{ color: INK, letterSpacing: "-.02em" }}>{m.short(all)}</span>
      <span aria-hidden="true" className="flex h-[6px] rounded-full overflow-hidden mt-3" style={{ background: TRACK }}>
        {ip > 0 && <span style={{ width: `${ipShare}%`, background: IP_COL, boxShadow: op > 0 ? "inset -2px 0 0 #fff" : undefined }} />}
        {op > 0 && <span style={{ width: `${100 - ipShare}%`, background: OP_COL }} />}
      </span>
      <span className="grid grid-cols-2 gap-2 mt-2 text-[11.5px] tabular-nums">
        <span className="flex items-center gap-1.5 min-w-0" title={`IP ${m.exact(ip)}`}><Swatch color={IP_COL} /><span style={{ color: SUB }}>IP</span><span className="truncate" style={{ color: INK }}>{m.short(ip)}</span></span>
        <span className="flex items-center gap-1.5 min-w-0" title={`OP ${m.exact(op)}`}><Swatch color={OP_COL} /><span style={{ color: SUB }}>OP</span><span className="truncate" style={{ color: INK }}>{m.short(op)}</span></span>
      </span>
      {share && <span className="block text-[11px] mt-1.5 tabular-nums" style={{ color: SUB }}>{pct(share.pct, 1)} of {share.of}</span>}
      {note && <span className="block text-[11px] mt-1 font-medium" style={{ color: SUB }}>{note}</span>}
    </>
  );
  const style: React.CSSProperties = { background: strong ? SEL_BG : CARD, border: `1px solid ${LINE}`, boxShadow: SH_CARD };
  const cls = "led-card block w-full text-left rounded-[18px] p-4 min-w-0";
  if (!onOpen) return <div className={cls} style={style}>{body}</div>;
  return (
    <button type="button" onClick={onOpen} className={`${cls} hcg-row focus-visible:outline focus-visible:outline-2`} style={style}
      aria-label={`${label}: ${m.exact(all)}; IP ${m.exact(ip)}, OP ${m.exact(op)}${share ? `; ${pct(share.pct, 1)} of ${share.of}` : ""}${note ? `; ${note}` : ""}${opens ? `. Opens ${opens}` : ""}`}>
      {body}
    </button>
  );
}
