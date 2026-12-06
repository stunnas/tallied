// Writes the examples gallery into examples/ at the repo root: every card src/examples/gallery.ts lists, at both
// widths, and the gallery's README. It draws everything first, then replaces the folder, so a failed draw leaves the
// old gallery in place and a card the gallery no longer lists is removed. gallery.test.ts fails when the folder
// differs from what this writes. gallery.ts finds the folder from its own place,
// so it's the same wherever the script runs.
// Usage: bun run examples (from the repo root)

import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { EXAMPLES_DIR, FONTS_DIR, renderGallery } from "../src/examples/gallery.ts";

const OUT = EXAMPLES_DIR;

const { files, readme } = await renderGallery(FONTS_DIR);
rmSync(OUT, { recursive: true, force: true });
for (const [path, svg] of files) {
  const target = join(OUT, path);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, svg);
}
writeFileSync(join(OUT, "README.md"), readme);
console.log(`Wrote ${files.size} cards and README.md to examples/`);
