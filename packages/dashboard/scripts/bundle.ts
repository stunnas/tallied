// The dashboard's scripts and the files its Card studio fetches, for scripts/build.ts: the page's script split into
// app.js, shared.js and studio.js (bundle), every font render-cards ships as fonts/<sha256>.txt (shippedFonts), and every
// language logo as logos/<sha256>.json (shippedLogos), which the scripts leave out (WITHOUT_LOGO_TABLE).

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { LANGUAGE_LOGOS } from "@tallied/render-cards";

const ROOT = join(import.meta.dir, "..", "..", "..");
const SOURCE = join(ROOT, "packages", "dashboard", "src");
/** render-cards' fonts folder. */
export const FONTS = join(ROOT, "packages", "render-cards", "fonts");

interface ManifestFamily {
  readonly folder: string;
  readonly license: { readonly file: string };
  readonly files: readonly {
    readonly file: string;
    readonly sha256: string;
    readonly axes?: { readonly wght?: readonly number[] };
  }[];
}

/** render-cards' font list, fonts/fonts.json: each family's folder, license and files, with each file's SHA-256. */
export function fontManifest(): Readonly<Record<string, ManifestFamily>> {
  return (
    JSON.parse(readFileSync(join(FONTS, "fonts.json"), "utf8")) as { readonly families: Record<string, ManifestFamily> }
  ).families;
}

/**
 * Bundles src/main.tsx for the browser, as the page's script, split so the Card studio's code (the card renderer and
 * HarfBuzz, imported by src/studio.tsx; the logos are files of their own, WITHOUT_LOGO_TABLE) loads only when the studio
 * opens: app.js, studio.js (the chunk app.js imports on demand), and shared.js (the code both use, such as React and
 * core). Bun names chunks by their content, so every file's imports are rewritten to these fixed names. `minify` false
 * keeps Bun's module comments, which name each package.
 */
export async function bundle(
  minify: boolean,
  logos: Readonly<Record<string, string>>,
  narrowMedia: string,
  roomyMedia: string,
): Promise<Map<string, string>> {
  const result = await Bun.build({
    entrypoints: [join(SOURCE, "main.tsx")],
    target: "browser",
    format: "esm",
    minify,
    // The narrow cards' media query, and the roomy one where the studio shows its preset column, come from the token
    // file, as the layout's breakpoints do (src/env.d.ts).
    // The studio's list of which languages have a logo, and each one's file (shippedLogos), as JSON text.
    define: {
      "process.env.NODE_ENV": '"production"',
      NARROW_MEDIA: JSON.stringify(narrowMedia),
      ROOMY_MEDIA: JSON.stringify(roomyMedia),
      LOGO_FILES: JSON.stringify(JSON.stringify(logos)),
    },
    plugins: [WITHOUT_LOGO_TABLE],
    splitting: true,
    naming: { entry: "app.js", chunk: "chunk-[hash].js" },
  });
  if (!result.success) {
    for (const log of result.logs) console.error(log);
    throw new Error("The dashboard didn't build.");
  }
  const entry = result.outputs.find((output) => output.kind === "entry-point");
  const chunks = result.outputs.filter((output) => output.kind === "chunk");
  if (entry === undefined || chunks.length !== 2 || result.outputs.length !== 3) {
    throw new Error("The dashboard's build didn't make app.js, a studio chunk and a shared chunk.");
  }
  const app = await entry.text();
  const fileOf = (path: string) => path.split("/").at(-1) ?? "";
  // The studio's chunk is the one app.js imports on demand; the other is the code they share.
  const onDemand = chunks.filter((chunk) =>
    new RegExp(`import\\(\\s*["']\\./${fileOf(chunk.path).replaceAll(".", "\\.")}["']`).test(app),
  );
  if (onDemand.length !== 1) throw new Error("app.js doesn't import exactly one chunk on demand.");
  const names = new Map(chunks.map((chunk) => [fileOf(chunk.path), chunk === onDemand[0] ? "studio.js" : "shared.js"]));
  const rename = (text: string) => [...names].reduce((out, [built, fixed]) => out.replaceAll(built, fixed), text);
  const files = new Map([["app.js", rename(app)]]);
  for (const chunk of chunks) {
    const name = names.get(fileOf(chunk.path));
    if (name === undefined) throw new Error(`The dashboard's build lost the name of ${chunk.path}.`);
    files.set(name, rename(await chunk.text()));
  }
  return files;
}

/**
 * The browser's copy of render-cards' cards/language-logos.ts: an empty table. Every logo Tallied ships stays out of
 * the page's scripts; the studio fetches only the logos of the data file's languages (shippedLogos) and gives them to
 * the renderer in the card's look, so a site publishes no logo its owner's languages don't draw.
 */
const WITHOUT_LOGO_TABLE: Bun.BunPlugin = {
  name: "without-logo-table",
  setup(build) {
    build.onLoad({ filter: /[\\/]render-cards[\\/]src[\\/]cards[\\/]language-logos\.ts$/ }, () => ({
      contents: "export const LANGUAGE_LOGOS = {};\n",
      loader: "js",
    }));
  },
};

/**
 * Every language logo render-cards ships (cards/language-logos.ts), each as JSON at logos/<sha256>.json, and each
 * language's file by its SHA-256. The run publishes only the files of the languages its data file names
 * (packages/action/src/dashboard.ts), and the studio fetches those, checking each against its SHA-256.
 */
export function shippedLogos(): { files: Map<string, string>; byLanguage: Record<string, string> } {
  const files = new Map<string, string>();
  const byLanguage: Record<string, string> = {};
  for (const [language, logo] of Object.entries(LANGUAGE_LOGOS).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    const text = `${JSON.stringify(logo)}\n`;
    const hash = createHash("sha256").update(text).digest("hex");
    files.set(`logos/${hash}.json`, text);
    byLanguage[language] = hash;
  }
  return { files, byLanguage };
}

/**
 * Every font file render-cards ships, as text: its bytes in base64, at fonts/<sha256>.txt, so the Card studio can draw
 * cards in any preset from the page's own site (src/studio-fonts.ts), and each file is checked against fonts/fonts.json
 * here and again in the browser. Text, so the run publishes them as exact copies like every other dashboard file.
 */
export function shippedFonts(): Map<string, string> {
  const files = new Map<string, string>();
  for (const family of Object.values(fontManifest())) {
    for (const file of family.files) {
      const bytes = readFileSync(join(FONTS, family.folder, file.file));
      const hash = createHash("sha256").update(bytes).digest("hex");
      if (hash !== file.sha256) throw new Error(`${family.folder}/${file.file} isn't the file fonts.json records`);
      files.set(`fonts/${hash}.txt`, bytes.toString("base64"));
    }
  }
  return files;
}

/** Every font family shippedFonts publishes, with its folder and license file, for the dashboard's notices. */
export function shippedFontFamilies(): { family: string; folder: string; license: string }[] {
  return Object.entries(fontManifest()).map(([family, entry]) => ({
    family,
    folder: entry.folder,
    license: join(FONTS, entry.folder, entry.license.file),
  }));
}
