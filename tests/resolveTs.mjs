// Lets the Node test runner load the app's TypeScript modules the way the bundler does: an
// import of "./liveProtocol" from a .ts file resolves to "./liveProtocol.ts". Node strips
// the types itself, but its ES module loader wants every relative import spelled with its
// extension, which the app's own imports (written for Next.js) never are.
// Loaded with `node --import ./tests/resolveTs.mjs` (package.json test:voice).
import { registerHooks } from "node:module";

const RELATIVE = /^\.{1,2}\//;
const HAS_EXTENSION = /\.[a-z]+$/i;

registerHooks({
  resolve(specifier, context, next) {
    if (RELATIVE.test(specifier) && !HAS_EXTENSION.test(specifier) && context.parentURL?.endsWith(".ts")) {
      return next(`${specifier}.ts`, context);
    }
    return next(specifier, context);
  },
});
