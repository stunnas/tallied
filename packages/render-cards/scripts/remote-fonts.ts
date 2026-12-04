// Writes fonts/remote.json: the fonts for other scripts that a run downloads only when a card's text needs them,
// because they're too big to keep in the repo (the four CJK families alone are about 50 MB). For each, in the order
// a card's text falls back to them: its file in github.com/google/fonts at SOURCE_COMMIT (the same commit as the fonts
// in the repo, from font-manifest.ts), its size and SHA-256 (which remote.ts checks every download against), its git
// blob ID (to compare a download with google/fonts' tree by hand), its variation axes, and the code points it covers
// that no font before it in this list covers, as ranges. So a character goes to the first of them that has it.
//
// The files are read from a folder they were downloaded into, laid out as google/fonts' `ofl/` folder is (one
// folder per family); the script never downloads anything itself.
// Usage: bun packages/render-cards/scripts/remote-fonts.ts <folder>   (from the repo root)

import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "opentype.js";
import { gitBlobId, SOURCE_COMMIT, SOURCE_REPOSITORY } from "./font-manifest.ts";

const OUT = "packages/render-cards/fonts/remote.json";

/** In fallback order: right-to-left scripts, then Chinese (Simplified before Traditional), Japanese, Korean, emoji. */
const FONTS: readonly { family: string; folder: string; file: string }[] = [
  { family: "Noto Sans Arabic", folder: "notosansarabic", file: "NotoSansArabic[wdth,wght].ttf" },
  { family: "Noto Sans Hebrew", folder: "notosanshebrew", file: "NotoSansHebrew[wdth,wght].ttf" },
  { family: "Noto Sans SC", folder: "notosanssc", file: "NotoSansSC[wght].ttf" },
  { family: "Noto Sans TC", folder: "notosanstc", file: "NotoSansTC[wght].ttf" },
  { family: "Noto Sans JP", folder: "notosansjp", file: "NotoSansJP[wght].ttf" },
  { family: "Noto Sans KR", folder: "notosanskr", file: "NotoSansKR[wght].ttf" },
  { family: "Noto Emoji", folder: "notoemoji", file: "NotoEmoji[wght].ttf" },
];

if (import.meta.main) {
  const dir = process.argv[2];
  if (dir === undefined) throw new Error("usage: remote-fonts.ts <folder with the downloaded fonts>");
  const seen = new Set<number>();
  const fonts = FONTS.map(({ family, folder, file }) => {
    const bytes = readFileSync(join(dir, folder, file));
    const font = parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
    const all = Object.keys(font.tables.cmap?.glyphIndexMap ?? {}).map(Number);
    const fresh = all.filter((cp) => !seen.has(cp)).sort((a, b) => a - b);
    for (const cp of all) seen.add(cp);
    const covers: [number, number][] = [];
    for (const cp of fresh) {
      const last = covers.at(-1);
      if (last !== undefined && cp === last[1] + 1) last[1] = cp;
      else covers.push([cp, cp]);
    }
    const axes = Object.fromEntries(
      (font.tables.fvar?.axes ?? []).map((axis) => [axis.tag, [axis.minValue, axis.defaultValue, axis.maxValue]]),
    );
    return {
      family,
      folder,
      file,
      size: bytes.byteLength,
      sha256: createHash("sha256").update(bytes).digest("hex"),
      gitBlob: gitBlobId(bytes),
      axes,
      covers,
    };
  });
  const out = { source: { repository: SOURCE_REPOSITORY, commit: SOURCE_COMMIT }, fonts };
  writeFileSync(OUT, `${JSON.stringify(out)}\n`);
}
