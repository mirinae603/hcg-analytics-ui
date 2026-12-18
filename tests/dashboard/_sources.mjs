// The app's source files, for the ratchet tests (hexRatchet, fontRatchet). The temporary preview
// routes (src/app/zz-*) are left out: they never ship.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const SOURCE = /\.(tsx?|jsx?|mjs|css)$/;

/** [path relative to the repo, text] for every source file under src/. */
export function sources() {
  const out = [];
  (function walk(dir) {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) { if (!/^zz-/.test(e.name)) walk(p); }
      else if (SOURCE.test(e.name)) out.push([relative(ROOT, p), readFileSync(p, "utf8")]);
    }
  })(join(ROOT, "src"));
  return out;
}
