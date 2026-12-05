// Builds the Action bundle, dist/index.js, and the license notices of the third-party code inside it,
// dist/THIRD-PARTY-LICENSES.txt: each bundled npm package, each vendored file listed in VENDORED, and each inlined part
// listed in INLINED. CI runs it and fails if either file differs from what's committed.
//
// Usage: bun run build (from the repo root)

import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const DIST = "packages/action/dist";

/**
 * Third-party files kept in this repo rather than installed, each with the license file that covers it. One marked
 * `whenBundled` goes into the notices only while the bundle holds it (the language logos, until the Action draws cards);
 * any other must be in the bundle.
 */
const VENDORED = [
  {
    file: "packages/core/src/languages/linguist-languages.json",
    name: "GitHub Linguist language data and vendored-path patterns",
    license: "packages/core/src/languages/LINGUIST-LICENSE",
  },
  {
    file: "packages/core/src/languages/paths.ts",
    name: "GitHub Linguist generated.rb path rules",
    license: "packages/core/src/languages/LINGUIST-LICENSE",
  },
  {
    file: "packages/render-cards/src/cards/language-logos.ts",
    name: "Language logos from Simple Icons, devicon and dotnet/brand, each its owner's trademark",
    license: "packages/render-cards/logos/LOGO-CREDITS.txt",
    whenBundled: true,
  },
];

/**
 * Third-party code inlined into a module's source at build time rather than imported, so it has no node_modules
 * comment of its own: when the module is in the bundle, its license file goes into the notices.
 */
const INLINED = [
  {
    module: "packages/render-cards/src/fonts/subset.ts",
    name: "HarfBuzz's subsetter, as harfbuzzjs 1.6.4's harfbuzz-subset.wasm",
    license: "packages/render-cards/src/fonts/HARFBUZZ-LICENSES.txt",
  },
  {
    module: "packages/render-cards/src/text/shape.ts",
    name: "HarfBuzz's shaper, as harfbuzzjs 1.6.4's harfbuzz.wasm",
    license: "packages/render-cards/src/fonts/HARFBUZZ-LICENSES.txt",
  },
];

const result = await Bun.build({
  entrypoints: ["packages/action/src/entry.ts"],
  target: "node",
  format: "esm",
  outdir: DIST,
  naming: "index.js",
});
if (!result.success) {
  for (const log of result.logs) console.error(log);
  process.exit(1);
}

// Bun marks each bundled module with a `// <path>` comment; a package's path starts with its folder in node_modules.
const bundle = readFileSync(join(DIST, "index.js"), "utf8");
const PACKAGE = /^\/\/ (node_modules\/\.bun\/[^/]+\/node_modules\/(?:@[^/]+\/)?[^/]+)\//gm;
const folders = [...new Set([...bundle.matchAll(PACKAGE)].map((m) => m[1] ?? ""))].sort();
// Every module comment under node_modules must name a package, so a change in Bun's comments or the install layout
// fails the build instead of leaving a package's notice out.
const moduleComments = bundle.match(/^\/\/ node_modules\//gm)?.length ?? 0;
const packageComments = [...bundle.matchAll(PACKAGE)].length;
// The bundle always holds core's yaml and typebox, so finding no package at all means the comments changed.
if (moduleComments !== packageComments || folders.length === 0) {
  console.error(`${moduleComments - packageComments} bundled module(s) under node_modules don't name a package.`);
  process.exit(1);
}

const notices = folders.map((folder) => {
  const manifest = JSON.parse(readFileSync(join(folder, "package.json"), "utf8")) as {
    name: string;
    version: string;
    license?: string;
  };
  const licenseFile = readdirSync(folder).find((name) => /^(licen[cs]e|copying)(\.(md|txt))?$/i.test(name));
  if (licenseFile === undefined) throw new Error(`${manifest.name} has no license file to copy into the notices.`);
  const text = readFileSync(join(folder, licenseFile), "utf8").trim();
  return `${manifest.name} ${manifest.version} (${manifest.license ?? "see below"})\n\n${text}\n`;
});

// A vendored file shows up in the bundle as its own `// <path>` module comment.
// The logos' data has a name of its own, so a bundle that holds it without its module comment fails here rather than
// leaving its notice out. Matched as a whole word, since other names (core's CARD_LANGUAGE_LOGOS) contain it, with any
// number Bun adds to a name it renames.
if (
  /\bLANGUAGE_LOGOS\d*\b/.test(bundle) &&
  !bundle.includes("\n// packages/render-cards/src/cards/language-logos.ts\n")
) {
  console.error("The bundle holds the language logos without their module comment: check Bun's module comments.");
  process.exit(1);
}
const vendored = VENDORED.filter((v) => !("whenBundled" in v) || bundle.includes(`\n// ${v.file}\n`)).map((v) => {
  if (!bundle.includes(`\n// ${v.file}\n`)) {
    console.error(`${v.file} isn't in the bundle: remove it from VENDORED, or check Bun's module comments.`);
    process.exit(1);
  }
  return `${v.name} (${v.file})\n\n${readFileSync(v.license, "utf8").trim()}\n`;
});

const inlined = INLINED.filter((i) => bundle.includes(`\n// ${i.module}\n`)).map(
  (i) => `${i.name} (inlined into ${i.module})\n\n${readFileSync(i.license, "utf8").trim()}\n`,
);
// Inlined wasm starts with its magic bytes, "AGFzbQ" in base64: if the bundle holds some but no INLINED module was
// found, Bun's module comments changed and a notice would be left out.
if (bundle.includes("AGFzbQ") && inlined.length === 0) {
  console.error("The bundle holds inlined wasm but no INLINED module: check Bun's module comments.");
  process.exit(1);
}

const header = "Third-party code bundled into dist/index.js, with each part's license.\n";
const parts = [header, ...notices, ...vendored, ...inlined];
writeFileSync(join(DIST, "THIRD-PARTY-LICENSES.txt"), parts.join(`\n${"-".repeat(80)}\n\n`));
console.log(`Built ${DIST}/index.js with ${folders.length} package(s) and ${vendored.length} vendored file(s).`);
