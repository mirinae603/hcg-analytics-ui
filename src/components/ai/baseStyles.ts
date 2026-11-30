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
import { T, EASE } from "./theme";

export const BASE_CSS = `
  @keyframes aiSk { 0% { background-position: 200% 0 } 100% { background-position: -200% 0 } }
  .ai-sk {
    border-radius: 6px;
    background: linear-gradient(90deg, ${T.sunk} 0%, ${T.hair} 45%, ${T.sunk} 90%);
    background-size: 200% 100%;
    animation: aiSk 1.4s linear infinite;
  }

  /* A header's icon button: New chat, History, Export, Expand, Close. */
  .ai-h-icon {
    border-radius: ${T.r}px; color: ${T.mut}; background: transparent;
    transition: background-color .14s ${EASE}, color .14s ${EASE};
  }
  .ai-h-icon:hover { background: ${T.hover}; color: ${T.ink}; }
  .ai-h-icon[aria-pressed="true"] { background: ${T.darkSoft}; color: ${T.ink}; }
  .ai-h-icon:focus-visible { outline: 2px solid ${T.dark}; outline-offset: 2px; }

  @media (prefers-reduced-motion: reduce) {
    .ai-sk { animation: none !important; background: ${T.sunk}; }
    .ai-h-icon { transition: none !important; }
  }
`;
