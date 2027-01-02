// The dashboard's scripts and the files its Card studio fetches, for scripts/build.ts: the page's script split into
// app.js, shared.js, studio.js, settings.js, help.js, controls.js and backdrop.js (bundle), every font render-cards ships as fonts/<sha256>.txt (shippedFonts), and every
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
 * Bundles src/main.tsx for the browser, as the page's script, split so code a page may not need loads only when it's
 * wanted: app.js; studio.js, the Card studio (the card renderer and HarfBuzz, imported by src/studio.tsx; the logos are
 * files of their own, WITHOUT_LOGO_TABLE), loaded when the studio opens or Settings' Cards section opens on a draft; settings.js, Settings with tallied.yml's
 * reader and the YAML library (src/settings.tsx) and the Overview's Approve and run, loaded when Settings opens or
 * the Overview or Help opens while someone is signed in; help.js, Help's topics (src/help.tsx), loaded when Help
 * opens; backdrop.js, the animated backgrounds
 * (src/backdrop-layer.tsx), fetched the first time one is shown (CRT warp, by default); shared.js, the code app.js
 * shares with them, such as React and core; and controls.js, the menus and popovers only the studio and Settings use.
 * Bun names chunks by their content, so every file's imports are rewritten to these fixed names, with this build's
 * version in the query. The files app.js
 * imports on demand are told apart by the name each exports (CHUNK): backdrop-layer.tsx's "tallied:backdrop" and
 * settings.tsx's "tallied:settings" and help.tsx's "tallied:help", which this file looks for and must match; the other
 * is the studio's. `minify`
 * false keeps Bun's module comments, which name each package.
 */
export async function bundle(
  minify: boolean,
  constants: Readonly<Record<string, string | number>>,
): Promise<{ readonly files: Map<string, string>; readonly version: string }> {
  const result = await Bun.build({
    entrypoints: [join(SOURCE, "main.tsx")],
    target: "browser",
    format: "esm",
    minify,
    // The values scripts/build.ts works out from the token file and the build's own files (src/env.d.ts lists each).
    define: {
      "process.env.NODE_ENV": '"production"',
      ...Object.fromEntries(Object.entries(constants).map(([name, value]) => [name, JSON.stringify(value)])),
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
  if (entry === undefined || result.outputs.length !== chunks.length + 1) {
    throw new Error("The dashboard's build didn't make one app.js.");
  }
  const app = await entry.text();
  const fileOf = (path: string) => path.split("/").at(-1) ?? "";
  const texts = new Map(await Promise.all(chunks.map(async (chunk) => [chunk, await chunk.text()] as const)));
  const imports = (text: string, chunk: Bun.BuildArtifact, onDemand: boolean) => {
    const file = fileOf(chunk.path).replaceAll(".", "\\.");
    return new RegExp(onDemand ? `import\\(\\s*["']\\./${file}["']` : `(?:from|import)\\s*["']\\./${file}["']`).test(
      text,
    );
  };
  const onDemand = chunks.filter((chunk) => imports(app, chunk, true));
  const marked = (marker: string) => onDemand.filter((chunk) => texts.get(chunk)?.includes(`"${marker}"`));
  const [backdrop, ...moreBackdrops] = marked("tallied:backdrop");
  const [settings, ...moreSettings] = marked("tallied:settings");
  const [help, ...moreHelps] = marked("tallied:help");
  const [studio, ...moreStudios] = onDemand.filter(
    (chunk) => chunk !== backdrop && chunk !== settings && chunk !== help,
  );
  if (
    onDemand.length !== 4 ||
    backdrop === undefined ||
    settings === undefined ||
    help === undefined ||
    studio === undefined ||
    moreBackdrops.length + moreSettings.length + moreHelps.length + moreStudios.length > 0
  ) {
    throw new Error("app.js doesn't import the studio's, Settings', Help's and the backdrop's chunks on demand.");
  }
  // Settings' Cards section draws its preview with the studio's chunk, which it must ask for on demand only: imported
  // as Settings starts, the renderer would load every time Settings opens.
  const settingsText = texts.get(settings) ?? "";
  if (!imports(settingsText, studio, true) || imports(settingsText, studio, false)) {
    throw new Error("settings.js doesn't import the studio's chunk on demand only.");
  }
  // The rest: what app.js imports as it starts (shared.js), and at most one more that only the pages loaded on demand
  // share (controls.js). More than that would be files the page's preload and the build's tests don't know.
  const rest = chunks.filter((chunk) => !onDemand.includes(chunk));
  const shared = rest.filter((chunk) => imports(app, chunk, false));
  const controls = rest.filter((chunk) => !shared.includes(chunk));
  if (shared.length !== 1 || controls.length > 1) {
    throw new Error("The dashboard's build didn't make one shared chunk and at most one for the studio and Settings.");
  }
  const fixed = new Map<Bun.BuildArtifact, string>([
    [backdrop, "backdrop.js"],
    [settings, "settings.js"],
    [help, "help.js"],
    [studio, "studio.js"],
    ...shared.map((chunk) => [chunk, "shared.js"] as const),
    ...controls.map((chunk) => [chunk, "controls.js"] as const),
  ]);
  const names = new Map(chunks.map((chunk) => [fileOf(chunk.path), fixed.get(chunk)] as const));
  // Each import is asked for with this build's version in its query, so a script the browser cached from one release
  // is never reused for another's address: the fixed names stay the same across releases, the version doesn't. Pages
  // ignores the query and serves the live file, so a page from before a release (left open, or kept by the browser for
  // up to ten minutes) can still load a newer script it hadn't fetched yet.
  const version = buildVersion([app, ...texts.values()]);
  const rename = (text: string) =>
    [...names].reduce(
      (out, [built, name]) => (name === undefined ? out : out.replaceAll(built, `${name}?v=${version}`)),
      text,
    );
  const files = new Map([["app.js", rename(app)]]);
  for (const chunk of chunks) {
    const name = names.get(fileOf(chunk.path));
    if (name === undefined) throw new Error(`The dashboard's build lost the name of ${chunk.path}.`);
    files.set(name, rename(texts.get(chunk) ?? ""));
  }
  return { files, version };
}

/** A short version for a build: the first 12 hex digits of the SHA-256 of what it made, in order. */
export function buildVersion(texts: readonly string[]): string {
  return createHash("sha256").update(texts.join("\0")).digest("hex").slice(0, 12);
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
