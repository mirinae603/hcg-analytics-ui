// What an answer's markdown needs before it reads like the rest of the app, as plain functions:
//   - a markdown table's figure columns align right, like the result table (rehypeNumericCells);
//   - inline `code` reads as words unless it is an identifier the reader needs (inlineCode):
//     the model sometimes backticks a SQL alias (`net_sales`), which is a database name, not
//     something a pharmacy head should read; a material code (`100234`) stays marked.
//
// No React and no JSX: tests/chat/answerStyles.test.mjs runs this file under `node --test`.
import { humanLabel } from "@/lib/aiFormat";

/** A cell that holds a figure: ₹, a digit, a sign or a minus first, or a % last. */
export function isNumericCell(text: string): boolean {
  const t = text.trim();
  return t !== "" && (/^[₹+\-−\d(]/.test(t) || /%$/.test(t)) && /\d/.test(t);
}

/** A hast node, as far as this file reads one. */
type HastNode = { type: string; tagName?: string; value?: string; children?: HastNode[]; properties?: Record<string, unknown> };

const textOf = (n: HastNode): string => (n.type === "text" ? n.value ?? "" : (n.children ?? []).map(textOf).join(""));
const elements = (n: HastNode, tag: string): HastNode[] =>
  (n.children ?? []).flatMap((c) => (c.type !== "element" ? [] : c.tagName === tag ? [c] : elements(c, tag)));
const cellsOf = (tr: HastNode) => (tr.children ?? []).filter((c) => c.type === "element" && (c.tagName === "td" || c.tagName === "th"));

/** Marks every cell of a figure column (all its body cells figures) with the class `num`. */
function markTable(table: HastNode) {
  const rows = elements(table, "tr");
  const body = rows.filter((tr) => cellsOf(tr).some((c) => c.tagName === "td"));
  const width = Math.max(0, ...rows.map((tr) => cellsOf(tr).length));
  for (let i = 0; i < width; i++) {
    const values = body.map((tr) => textOf(cellsOf(tr)[i] ?? { type: "text", value: "" }).trim()).filter(Boolean);
    if (!values.length || !values.every(isNumericCell)) continue;
    for (const tr of rows) {
      const cell = cellsOf(tr)[i];
      if (!cell) continue;
      const props = (cell.properties ??= {});
      const cls = Array.isArray(props.className) ? (props.className as string[]) : [];
      props.className = [...cls, "num"];
    }
  }
}

/** A rehype plugin: a markdown table's figure columns right-aligned (see markTable). */
export function rehypeNumericCells() {
  return (tree: HastNode) => {
    const walk = (n: HastNode) => {
      if (n.type === "element" && n.tagName === "table") markTable(n);
      else (n.children ?? []).forEach(walk);
    };
    walk(tree);
  };
}

/** An identifier the reader needs: a code with a digit in it ("100234", "M065-INJECTIONS"). */
const IDENTIFIER = /^(?=.*\d)[A-Z0-9][A-Z0-9./-]*$/i;
/** A database name: lower-case words joined by underscores ("net_sales", "share_pct"). */
const SQL_NAME = /^[a-z][a-z0-9]*(_[a-z0-9]+)+$/;

/** How inline code reads in an answer: an identifier stays marked as one; a database name
 *  becomes its plain words, lower-case mid-sentence ("net sales", "share %"); anything else
 *  reads as the plain text it is. */
export function inlineCode(raw: string): { id: boolean; text: string } {
  const t = raw.trim();
  if (IDENTIFIER.test(t) && !SQL_NAME.test(t)) return { id: true, text: t };
  if (!SQL_NAME.test(t)) return { id: false, text: raw };
  const words = humanLabel(t);
  // Keep a leading acronym ("IP revenue"); lower the first letter of an ordinary word.
  return { id: false, text: /^[A-Z][a-z]/.test(words) ? words[0].toLowerCase() + words.slice(1) : words };
}
