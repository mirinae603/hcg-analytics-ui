// Export helpers for the AI Analyst — a single answer or the whole conversation,
// to Excel (SheetJS) or PDF (jsPDF + Plotly image + autotable).
import type { AiMsg } from "@/context/AiChatContext";
// One formatting layer, shared with the on-screen table. Everything below used to format
// its own way, which is why the export shipped "2,025", "total_qty" and "plant" long after
// the screen was correct.
import { cellText, cellValue, hospitalise, plainText, tableHtml, tableLayout, tableTsv } from "@/lib/aiFormat";
import { saveBlob } from "@/components/portfolio/table/exportCsv";
import { csvCell } from "@/components/portfolio/table/csvText";
import { COLORS } from "@/styles/tokens";

export type Turn = { question: string; answer: string; figures: any[]; tables: NonNullable<AiMsg["table"]>[] };

export function groupTurns(messages: AiMsg[]): Turn[] {
  const turns: Turn[] = [];
  let cur: Turn | null = null;
  for (const m of messages) {
    if (m.role === "user") { cur = { question: m.text || "", answer: "", figures: [], tables: [] }; turns.push(cur); }
    else if (cur) {
      if (m.kind === "text") cur.answer += (cur.answer ? "\n\n" : "") + (m.text || "");
      else if (m.kind === "plotly" && m.figure) cur.figures.push(m.figure);
      else if (m.kind === "table" && m.table) cur.tables.push(m.table);
    }
  }
  return turns.filter((t) => t.question || t.answer || t.tables.length);
}

const stamp = () => new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
const clean = (s: string, n = 28) => (s || "sheet").replace(/[^\w ]+/g, "").trim().slice(0, n) || "sheet";

// jsPDF's built-in Helvetica can't render ₹ (U+20B9) or emoji — swap ₹→"Rs " and drop
// anything outside Latin-1 so the PDF never shows garbage glyphs. A minus sign (U+2212, as a
// money cell prints one) becomes a hyphen first: dropped, it would flip the figure's sign.
const pdfSafe = (s: unknown): string => String(s ?? "").replace(/₹\s?/g, "Rs ").replace(/−/g, "-").replace(/[^\n\r\t\x20-\xFF]/g, "");

// ── EXCEL ─────────────────────────────────────────────────────────────────
export async function exportExcel(turns: Turn[], filename: string) {
  const XLSX = await import("xlsx");
  const wb = XLSX.utils.book_new();
  const convo = turns.map((t, i) => ({ "#": i + 1, Question: t.question, Answer: t.answer.replace(/\n+/g, " ") }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(convo.length ? convo : [{ Question: "", Answer: "" }]), "Conversation");
  const used = new Set<string>(["Conversation"]);
  turns.forEach((t, ti) => {
    t.tables.forEach((tbl, bi) => {
      // The screen's layout, with figures as numbers a sheet can add up (aiFormat.cellValue).
      const l = tableLayout(tbl);
      const rows = l.rows.map((r) => Object.fromEntries(l.labels.map((label, i) => [label, cellValue(l, r, i)])));
      let name = clean(tbl.title || `Q${ti + 1}`, 22) + (t.tables.length > 1 ? `_${bi + 1}` : "");
      let nm = name; let k = 1; while (used.has(nm)) nm = `${name}_${k++}`.slice(0, 31);
      used.add(nm);
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows.length ? rows : [{ note: "no rows" }]), nm.slice(0, 31));
    });
  });
  XLSX.writeFile(wb, `${filename}-${stamp()}.xlsx`);
}

// ── PDF ───────────────────────────────────────────────────────────────────
async function figureToPng(figure: any): Promise<string | null> {
  try {
    // A dynamic import, not require(): the require was resolved at build time and pulled
    // Plotly into the chat's chunk, which the floater then loaded on every dashboard page.
    const mod: any = await import("plotly.js-dist-min");
    const Plotly = mod.default ?? mod;
    // The exported PNG rendered the RAW backend figure — still in the backend's default blue, a blue that
    // appears nowhere in this product, with "plants" in its title. Theme it the same way
    // the on-screen chart is themed before rasterising.
    const { themeFigure } = await import("@/components/ai/plotlyTheme");
    const themed = themeFigure(figure);
    const layout = { ...themed.layout, paper_bgcolor: COLORS.surface, plot_bgcolor: COLORS.surface };
    if (layout.title?.text) layout.title = { ...layout.title, text: hospitalise(String(layout.title.text)) };
    return await Plotly.toImage({ data: themed.data, layout }, { format: "png", width: 820, height: 420, scale: 1.4 });
  } catch { return null; }
}

export async function exportPdf(turns: Turn[], title: string) {
  // `.default`, not `{ jsPDF }`: package.json still carries @types/jspdf 1.3 (`export =`),
  // which shadows jspdf 3's own types, so the named import fails to type-check (TS2339)
  // though the ES build exports both. Typed loosely until that stale package is removed.
  const JsPDF: any = (await import("jspdf")).default;
  const autoTable = (await import("jspdf-autotable")).default;
  const doc = new JsPDF({ unit: "pt", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const M = 40;
  let y = M;
  const ensure = (h: number) => { if (y + h > doc.internal.pageSize.getHeight() - M) { doc.addPage(); y = M; } };

  doc.setFont("helvetica", "bold"); doc.setFontSize(16); doc.setTextColor(31, 35, 51);
  doc.text("HCG AI Analyst", M, y); y += 18;
  doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(140, 145, 160);
  doc.text(new Date().toLocaleString(), M, y); y += 20;

  for (const t of turns) {
    ensure(70);
    if (t.question) {
      // question chip
      doc.setFillColor(65, 59, 53); doc.roundedRect(M, y - 12, Math.min(doc.getTextWidth(pdfSafe(t.question)) + 34, W - 2 * M), 22, 5, 5, "F");
      doc.setFont("helvetica", "bold"); doc.setFontSize(11); doc.setTextColor(255, 255, 255);
      doc.text(pdfSafe(hospitalise(t.question)).slice(0, 120), M + 12, y + 3); y += 22;
    }
    if (t.answer) {
      doc.setFont("helvetica", "normal"); doc.setFontSize(10.5); doc.setTextColor(55, 62, 82);
      const a = doc.splitTextToSize(pdfSafe(hospitalise(plainText(t.answer, { tables: "drop" }))), W - 2 * M);
      ensure(a.length * 14 + 6);
      doc.text(a, M, y); y += a.length * 14 + 10;
    }
    for (const fig of t.figures) {
      const png = await figureToPng(fig);
      if (png) { const h = (W - 2 * M) * (420 / 820); ensure(h + 12); doc.addImage(png, "PNG", M, y, W - 2 * M, h); y += h + 14; }
    }
    for (const tbl of t.tables) {
      const l = tableLayout(tbl);
      const head = [l.labels.map((h) => pdfSafe(h))];
      const body = l.rows.slice(0, 40).map((r) => l.cols.map((_, i) => pdfSafe(cellText(l, r, i, ""))));
      ensure(60);
      autoTable(doc, { head, body, startY: y, margin: { left: M, right: M }, styles: { fontSize: 8.5, cellPadding: 4, font: "helvetica" },
        headStyles: { fillColor: [65, 59, 53], textColor: 255, fontStyle: "bold" }, alternateRowStyles: { fillColor: [247, 248, 251] }, theme: "grid" });
      // @ts-ignore
      y = (doc as any).lastAutoTable.finalY + 16;
    }
    // divider
    ensure(14); doc.setDrawColor(235, 237, 242); doc.line(M, y, W - M, y); y += 16;
  }
  doc.save(`${clean(title, 30)}-${stamp()}.pdf`);
}

// ── ONE TABLE, TO SHARE ───────────────────────────────────────────────────
// Each table under an answer can be copied (into an email, chat or sheet), saved as a CSV, or
// handed to the device's share sheet, in the order and units the screen shows (aiFormat
// tableLayout). A copy carries the printed figures as HTML and plain numbers as text, so a
// sheet can add them up; the CSV the exact ones (9.68e7, as every Export in the app writes them).
type AiTable = NonNullable<AiMsg["table"]>;

const tableName = (table: AiTable) => clean(hospitalise(table.title || "AI Analyst table"), 48).replace(/\s+/g, "-");

/** The table as a CSV file: exact values, the code column first, Excel-safe (BOM, quoting). */
export function tableCsvFile(table: AiTable): File {
  const { cols, rows, names } = tableLayout(table);
  const lines = [names.map((l) => csvCell(l)).join(","), ...rows.map((r) => cols.map((c) => csvCell(r[c.key])).join(","))];
  return new File([`\uFEFF${lines.join("\r\n")}\r\n`], `${tableName(table)}-${stamp()}.csv`, { type: "text/csv;charset=utf-8" });
}

/** Puts `html` and its plain-text twin on the clipboard: the HTML where the target takes it (mail,
 *  Word, Teams), the text everywhere else (a sheet, a terminal, WhatsApp). Resolves false when the
 *  browser refuses the clipboard. */
export async function copyRich(html: string, text: string): Promise<boolean> {
  try {
    if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
      await navigator.clipboard.write([new ClipboardItem({
        "text/html": new Blob([html], { type: "text/html" }),
        "text/plain": new Blob([text], { type: "text/plain" }),
      })]);
      return true;
    }
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // The Clipboard API needs a secure context; an http:// box falls back to the old path.
    const ta = document.createElement("textarea");
    ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch { ok = false; }
    document.body.removeChild(ta);
    return ok;
  }
}

/** Copies the table: formatted for an email, plain numbers for a sheet (aiFormat tableTsv). */
export const copyTable = (table: AiTable): Promise<boolean> => copyRich(tableHtml(table), tableTsv(table));

/** The rendered answer as clean HTML for a paste: the elements and their text, without the
 *  screen's classes, inline styles or icons. */
export function answerHtml(el: HTMLElement): string {
  const copy = el.cloneNode(true) as HTMLElement;
  copy.querySelectorAll("svg, [aria-hidden='true'], button").forEach((n) => n.remove());
  copy.querySelectorAll("*").forEach((n) => { n.removeAttribute("class"); n.removeAttribute("style"); });
  return copy.innerHTML;
}

/** Copies an answer: the rendered prose as HTML, and the written text without its markdown
 *  (aiFormat plainText), the unchecked-figures caveat kept in both. */
export const copyAnswer = (el: HTMLElement | null, markdown: string): Promise<boolean> => {
  const text = plainText(markdown);
  return copyRich(el ? answerHtml(el) : text, text);
};

/** Saves the table as a CSV download. */
export function downloadTableCsv(table: AiTable): void {
  const f = tableCsvFile(table);
  saveBlob(f, f.name);
}

/** Whether this device can hand a file to its share sheet (most phones, Windows and macOS). */
export function canShareFiles(): boolean {
  try {
    if (typeof navigator === "undefined" || !navigator.canShare) return false;
    return navigator.canShare({ files: [new File(["x"], "x.csv", { type: "text/csv" })] });
  } catch {
    return false;
  }
}

/** Hands the table's CSV to the device's share sheet (mail, Teams, WhatsApp…). Resolves false
 *  when the reader closes the sheet or the device refuses. */
export async function shareTable(table: AiTable, question?: string): Promise<boolean> {
  const file = tableCsvFile(table);
  try {
    await navigator.share({ files: [file], title: hospitalise(table.title || "AI Analyst table"), text: question ? hospitalise(question) : undefined });
    return true;
  } catch {
    return false;
  }
}
