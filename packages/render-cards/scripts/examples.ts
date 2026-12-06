// Writes the examples gallery into examples/ at the repo root: every card src/examples/gallery.ts lists, at both
// widths, and the gallery's README. Old files there are removed first, so a card the gallery no longer lists goes too.
// gallery.test.ts fails when the folder differs from what this writes.
// Usage: bun run examples (from the repo root)

import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { renderCard } from "../src/card/render.tsx";
import { galleryFiles, galleryReadme } from "../src/examples/gallery.ts";

const OUT = "examples";
const FONTS = new URL("../fonts/", import.meta.url);

rmSync(OUT, { recursive: true, force: true });
const alts = new Map<string, string>();
for (const file of galleryFiles()) {
  // No remote fonts: the sample text needs only the fonts the repo keeps.
  const card = await renderCard(file.spec, FONTS);
  const path = join(OUT, file.path);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, card.svg);
  alts.set(file.path, card.alt);
}
writeFileSync(join(OUT, "README.md"), galleryReadme(alts));
console.log(`Wrote ${alts.size} cards and README.md to ${OUT}/`);
