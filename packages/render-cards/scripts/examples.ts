// Writes the examples gallery into examples/ at the repo root, as src/examples/pages.ts draws it: the cards, the
// trophies and every page. It draws everything first, then replaces the folder, so a failed draw leaves the old gallery
// in place and a file the gallery no longer has is removed. gallery.test.ts fails when the folder differs from what
// this writes. pages.ts finds the folder from its own place, so it's the same wherever the script runs.
// Usage: bun run examples (from the repo root)

import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { EXAMPLES_DIR, FONTS_DIR, renderGallery } from "../src/examples/pages.ts";

const OUT = EXAMPLES_DIR;

const files = await renderGallery(FONTS_DIR);
rmSync(OUT, { recursive: true, force: true });
for (const [path, text] of files) {
  const target = join(OUT, path);
  // Every path is the gallery's own, but a file is never written outside examples/.
  if (relative(OUT, target).startsWith(`..${sep}`)) throw new Error(`${path} is outside examples/`);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, text);
}
console.log(`Wrote ${files.size} files to examples/`);
