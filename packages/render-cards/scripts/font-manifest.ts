// Writes fonts/fonts.json from the font files beside it: each family's folder, and for each file its SHA-256 and
// either its variation axes (min, default, max) or its fixed weight. fonts.test.ts checks the manifest against the
// files, so a font swapped without rerunning this fails CI.
//
// The files come from github.com/google/fonts at SOURCE_COMMIT, each family's upright TTFs and its OFL.txt.
// Usage: bun packages/render-cards/scripts/font-manifest.ts (from the repo root)

import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { parse } from "opentype.js";

const DIR = "packages/render-cards/fonts";
const SOURCE_COMMIT = "4662aa00aa3cbe69de11428b65ead922c2ab9683";

/** Each family Tallied's presets use, and its folder in google/fonts' `ofl/` and in fonts/. */
const FAMILIES: Record<string, string> = {
  "Atkinson Hyperlegible Next": "atkinsonhyperlegiblenext",
  "Bricolage Grotesque": "bricolagegrotesque",
  Fredoka: "fredoka",
  Geist: "geist",
  "Geist Mono": "geistmono",
  "IBM Plex Mono": "ibmplexmono",
  "IBM Plex Sans": "ibmplexsans",
  "JetBrains Mono": "jetbrainsmono",
  Manrope: "manrope",
  Orbitron: "orbitron",
  Outfit: "outfit",
  "Schibsted Grotesk": "schibstedgrotesk",
  Sora: "sora",
  Unbounded: "unbounded",
  VT323: "vt323",
};

const families: Record<string, unknown> = {};
for (const [family, folder] of Object.entries(FAMILIES)) {
  const files = readdirSync(`${DIR}/${folder}`)
    .filter((file) => file.endsWith(".ttf"))
    .sort()
    .map((file) => {
      const bytes = readFileSync(`${DIR}/${folder}/${file}`);
      const font = parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
      const axes = Object.fromEntries(
        (font.tables.fvar?.axes ?? []).map((axis) => [axis.tag, [axis.minValue, axis.defaultValue, axis.maxValue]]),
      );
      const sha256 = createHash("sha256").update(bytes).digest("hex");
      return Object.keys(axes).length > 0
        ? { file, sha256, axes }
        : { file, sha256, weight: font.tables.os2?.usWeightClass };
    });
  families[family] = { folder, files };
}
const manifest = { source: { repository: "https://github.com/google/fonts", commit: SOURCE_COMMIT }, families };
writeFileSync(`${DIR}/fonts.json`, `${JSON.stringify(manifest, null, 2)}\n`);
