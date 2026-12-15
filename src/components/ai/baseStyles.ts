// The few chat classes that more than one surface draws: the loading skeleton and the 32px
// header icon button. Rendered by AiChat, AiSessions AND the pop-up's panel (AiFloater),
// because each of them can be on screen without the others: the pop-up's History view
// unmounts AiChat, and with it AiChat's stylesheet, which is why the history skeleton there
// used to be invisible. The same rules written twice on one page are harmless.
//
// Small and cheap on purpose: AiFloater is on every dashboard route and imports this
// statically, so nothing heavier than the theme comes in with it.
//
// Like chatStyles.ts, this sheet is NOT in a cascade layer, so it beats every Tailwind
// utility whatever the specificity. A class here sets colour, shape and motion only; size
// and display stay in the markup's utilities (`w-8 h-8 inline-flex …`), or an `md:hidden`
// on the same button silently loses and the button shows at every width.
import { COLORS } from "@/styles/tokens";
import { T, EASE } from "./theme";

export const BASE_CSS = `
  /* A loading placeholder: the skeleton colour with a gentle pulse (DESIGN.md "Loading"). */
  @keyframes aiSk { 0%, 100% { opacity: 1 } 50% { opacity: .55 } }
  .ai-sk {
    border-radius: ${T.rs}px;
    background: ${COLORS.skeleton};
    animation: aiSk 1.2s ${EASE} infinite;
  }

  /* A header's icon button: New chat, History, Export, Expand, Close. */
  .ai-h-icon {
    border-radius: ${T.r}px; color: ${T.mut}; background: transparent;
    transition: background-color .12s ${EASE}, color .12s ${EASE};
  }
  .ai-h-icon:hover { background: ${T.tile}; color: ${T.ink}; }
  .ai-h-icon[aria-pressed="true"] { background: ${T.tile}; color: ${T.ink}; }
  .ai-h-icon:focus-visible { outline: 2px solid ${T.accent}; outline-offset: 2px; }

  @media (prefers-reduced-motion: reduce) {
    .ai-sk { animation: none !important; }
    .ai-h-icon { transition: none !important; }
  }
`;
