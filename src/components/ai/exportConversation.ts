// Export the whole conversation to Excel or PDF: the full page's header and the pop-up's
// header both offer it.
//
// The export library (SheetJS, jsPDF, and Plotly for the chart images) is loaded on the
// click, not imported: the pop-up's header is on every dashboard route, and a static import
// there would carry all of it onto pages where nobody opens the chat.
import type { AiMsg } from "@/context/AiChatContext";

export async function exportConversation(messages: AiMsg[], kind: "excel" | "pdf"): Promise<void> {
  const { groupTurns, exportExcel, exportPdf } = await import("@/lib/aiExport");
  const turns = groupTurns(messages);
  if (!turns.length) return;
  if (kind === "excel") await exportExcel(turns, "hcg-ai-conversation");
  else await exportPdf(turns, "HCG AI Conversation");
}
