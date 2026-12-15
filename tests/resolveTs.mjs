// Lets the Node test runner load the app's TypeScript modules the way the bundler does:
//   - an import of "./liveProtocol" from a .ts file resolves to "./liveProtocol.ts";
//   - an import of "@/lib/aiFormat" resolves to "src/lib/aiFormat.ts" (tsconfig "paths").
// Node strips the types itself, but its ES module loader wants every relative import spelled
// with its extension, which the app's own imports (written for Next.js) never are, and it knows
// nothing of the "@/" alias. Only .ts modules load this way: Node cannot strip .tsx.
// Loaded with `node --import ./tests/resolveTs.mjs` (package.json test:voice, test:chat,
// test:dashboard).
import { registerHooks } from "node:module";

const RELATIVE = /^\.{1,2}\//;
const ALIAS = /^@\//;
const HAS_EXTENSION = /\.[a-z]+$/i;
const SRC = new URL("../src/", import.meta.url);

registerHooks({
  resolve(specifier, context, next) {
    if (ALIAS.test(specifier)) {
      const path = specifier.slice(2);
      return next(new URL(HAS_EXTENSION.test(path) ? path : `${path}.ts`, SRC).href, context);
    }
    if (RELATIVE.test(specifier) && !HAS_EXTENSION.test(specifier) && context.parentURL?.endsWith(".ts")) {
      return next(`${specifier}.ts`, context);
    }
    return next(specifier, context);
  },
});
