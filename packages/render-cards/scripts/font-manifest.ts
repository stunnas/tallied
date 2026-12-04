// Writes fonts/fonts.json from the font files beside it: each family's folder, its license file's git blob ID, and for
// each font file its SHA-256, its git blob ID and either its variation axes (min, default, max) or its fixed weight.
// fonts.test.ts checks the manifest against the files, so a font swapped without rerunning this fails CI.
//
// The files come from github.com/google/fonts at SOURCE_COMMIT, each family's upright TTFs and its OFL.txt. A git blob
// ID is what that repo's tree lists for the same file, so a copy can be compared with upstream:
// gh api "repos/google/fonts/git/trees/<commit>:ofl/<folder>".
// Usage: bun run fonts (from the repo root)

import { createHash } from "node:crypto";

import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { parse } from "opentype.js";

const DIR = "packages/render-cards/fonts";
/** The repository every font, in the repo or downloaded, comes from. */
export const SOURCE_REPOSITORY = "https://github.com/google/fonts";
export const SOURCE_COMMIT = "5bd87dfc525c8a0d1d8529d3684716e00c3fc59a";
const SOURCE_DATE = "2026-11-18T15:12:23Z";

/** The ID git gives a file's content: SHA-1 of "blob <size>\\0" and the bytes. */
export function gitBlobId(bytes: Uint8Array): string {
  return createHash("sha1").update(`blob ${bytes.byteLength}\0`).update(bytes).digest("hex");
}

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
if (import.meta.main) {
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
        const gitBlob = gitBlobId(bytes);
        return Object.keys(axes).length > 0
          ? { file, sha256, gitBlob, axes }
          : { file, sha256, gitBlob, weight: font.tables.os2?.usWeightClass };
      });
    const license = { file: "OFL.txt", gitBlob: gitBlobId(readFileSync(`${DIR}/${folder}/OFL.txt`)) };
    families[family] = { folder, license, files };
  }
  const manifest = {
    source: { repository: SOURCE_REPOSITORY, commit: SOURCE_COMMIT, committed: SOURCE_DATE },
    families,
  };
  writeFileSync(`${DIR}/fonts.json`, `${JSON.stringify(manifest, null, 2)}\n`);
}
