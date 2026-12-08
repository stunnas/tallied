// Builds the Action bundle, dist/index.js, and the license notices of the third-party code inside it,
// dist/THIRD-PARTY-LICENSES.txt: each bundled npm package, each vendored file listed in VENDORED, and each inlined part
// listed in INLINED. It first builds the dashboard (packages/dashboard/scripts/build.ts) into dist/dashboard/, with its
// own THIRD-PARTY-LICENSES.txt (the npm packages and vendored files bundled into app.js, shared.js, studio.js and backdrop.js, the
// inlined HarfBuzz wasm, the fonts in fonts.css and fonts/, and the credits of the language logos in logos/), and
// writes each dashboard file's SHA-256 to src/dashboard-files.json, which the bundle carries: a run publishes the
// dashboard and skips the leak test only for files that match it exactly (src/dashboard.ts). It also writes each
// language's logo file to src/dashboard-logos.json, by which a run publishes only its data file's languages' logos. CI
// runs it and fails if dist/ or src/dashboard-files.json differs from what's committed; a stale
// src/dashboard-logos.json fails dashboard.test.ts instead.
//
// Usage: bun run build (from the repo root)

import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { buildDashboard, dashboardFonts, TAILWIND } from "../../dashboard/scripts/build.ts";
import { shippedFontFamilies } from "../../dashboard/scripts/bundle.ts";

const DIST = "packages/action/dist";

/**
 * Third-party files kept in this repo rather than installed, each with the license file that covers it. Each must be in
 * the bundle it's for (the Action's, unless `dashboard` says the dashboard's), so its notice is never left out.
 */
const VENDORED: readonly {
  readonly file: string;
  readonly name: string;
  readonly license: string;
  readonly dashboard?: true;
}[] = [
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
  },
  ...(["CRTWarp", "PixelBlast", "FaultyTerminal"] as const).map((component) => ({
    file: `packages/dashboard/src/backgrounds/react-bits/${component}.tsx`,
    name: `React Bits' ${component}, by David Haz, used as part of the dashboard's backgrounds`,
    license: "packages/dashboard/src/backgrounds/react-bits/LICENSE.md",
    dashboard: true as const,
  })),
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

const RULE = `\n${"-".repeat(80)}\n\n`;

/**
 * License files for npm packages that publish none, kept in this repo from each package's own repository, by package
 * name: react-remove-scroll-bar (MIT, which Radix's menus and popover bundle) has its LICENSE on GitHub only, kept
 * from github.com/theKashey/react-remove-scroll-bar at commit 7301c160fda44cb8cf2b9fdfde61efad35736196 (the latest to
 * change it).
 */
const MISSING_LICENSES: Readonly<Record<string, string>> = {
  "react-remove-scroll-bar": "packages/action/licenses/react-remove-scroll-bar-LICENSE",
};

/** An npm package's notice from its folder: name, version and license, then its license file, with `note` if given. */
function packageNotice(folder: string, note?: string): string {
  const manifest = JSON.parse(readFileSync(join(folder, "package.json"), "utf8")) as {
    name: string;
    version: string;
    license?: string;
  };
  const licenseFile = readdirSync(folder).find((name) => /^(licen[cs]e|copying)(\.(md|txt))?$/i.test(name));
  const kept = MISSING_LICENSES[manifest.name];
  if (licenseFile === undefined && kept === undefined) {
    throw new Error(`${manifest.name} has no license file to copy into the notices.`);
  }
  // Some ship with Windows line endings (tslib's): every published file has LF only, so its SHA-256 holds.
  const text = readFileSync(licenseFile === undefined ? (kept ?? "") : join(folder, licenseFile), "utf8")
    .replaceAll("\r\n", "\n")
    .trim();
  return `${manifest.name} ${manifest.version} (${manifest.license ?? "see below"})${note === undefined ? "" : `, ${note}`}\n\n${text}\n`;
}

/**
 * The notices for a bundle's text: each npm package Bun marks with a `// <path>` module comment, each VENDORED file and
 * each INLINED module found in it. A VENDORED file meant for this bundle (`which`) but missing from it stops the build,
 * so a stale list is caught; the dashboard's bundle may also hold some of the Action's.
 */
function noticesOf(
  bundle: string,
  which: "action" | "dashboard",
): { readonly parts: string[]; readonly packages: number } {
  // Bun marks each bundled module with a `// <path>` comment; a package's path starts with its folder in node_modules.
  const PACKAGE = /^\/\/ (node_modules\/\.bun\/[^/]+\/node_modules\/(?:@[^/]+\/)?[^/]+)\//gm;
  const folders = [...new Set([...bundle.matchAll(PACKAGE)].map((m) => m[1] ?? ""))].sort();
  // Every module comment under node_modules must name a package, so a change in Bun's comments or the install layout
  // fails the build instead of leaving a package's notice out.
  const moduleComments = bundle.match(/^\/\/ node_modules\//gm)?.length ?? 0;
  const packageComments = [...bundle.matchAll(PACKAGE)].length;
  // Both bundles always hold core's yaml and typebox, so finding no package at all means the comments changed.
  if (moduleComments !== packageComments || folders.length === 0) {
    console.error(`${moduleComments - packageComments} bundled module(s) under node_modules don't name a package.`);
    process.exit(1);
  }
  // Every other module must be the repo's own (packages/ or tokens/): anything else, such as a polyfill Bun bundles for a
  // Node built-in (its comment is `// node:crypto`), has no notice here, so it fails the build rather than ship
  // uncredited, and a browser bundle that reaches Node-only code is caught.
  const foreign = [...bundle.matchAll(/^\/\/ (\S+)$/gm)]
    .map((m) => m[1] ?? "")
    .filter((path) => !/^(node_modules|packages|tokens)\//.test(path));
  if (foreign.length > 0) {
    console.error(`Bundled module(s) with no notice, neither a package nor the repo's own: ${[...new Set(foreign)]}`);
    process.exit(1);
  }
  const notices = folders.map((folder) => packageNotice(folder));
  // A vendored file shows up in the bundle as its own `// <path>` module comment.
  const vendored = VENDORED.filter((v) => {
    const found = bundle.includes(`\n// ${v.file}\n`);
    if (!found && (v.dashboard === true) === (which === "dashboard")) {
      console.error(`${v.file} isn't in the bundle: remove it from VENDORED, or check Bun's module comments.`);
      process.exit(1);
    }
    return found;
  }).map((v) => `${v.name} (${v.file})\n\n${readFileSync(v.license, "utf8").trim()}\n`);
  // Modules that share a license file share one notice, naming each, so the same text isn't written twice.
  const inlinedByLicense = new Map<string, (typeof INLINED)[number][]>();
  for (const i of INLINED.filter((i) => bundle.includes(`\n// ${i.module}\n`))) {
    inlinedByLicense.set(i.license, [...(inlinedByLicense.get(i.license) ?? []), i]);
  }
  const inlined = [...inlinedByLicense].map(
    ([license, items]) =>
      `${items.map((i) => `${i.name} (inlined into ${i.module})`).join("\n")}\n\n${readFileSync(license, "utf8").trim()}\n`,
  );
  // Inlined wasm starts with its magic bytes, "AGFzbQ" in base64: if the bundle holds some but no INLINED module was
  // found, Bun's module comments changed and a notice would be left out.
  if (bundle.includes("AGFzbQ") && inlined.length === 0) {
    console.error("The bundle holds inlined wasm but no INLINED module: check Bun's module comments.");
    process.exit(1);
  }
  return { parts: [...notices, ...vendored, ...inlined], packages: folders.length };
}

// The dashboard first, since the bundle carries its files' SHA-256s.
const DASHBOARD = join(DIST, "dashboard");
const dashboard = await buildDashboard();
const dashboardNotices = noticesOf(dashboard.unminified, "dashboard");
const fonts = dashboardFonts().map(
  ({ family, file, license }) =>
    `${family} (${relative(".", file).replaceAll("\\", "/")}), embedded unchanged in fonts.css\n\n${readFileSync(license, "utf8").trim()}\n`,
);
// The Card studio's fonts (fonts/<sha256>.txt): every family render-cards ships, unchanged, each with its license.
const studioFonts = shippedFontFamilies().map(
  ({ family, license }) =>
    // IBM Plex's license files have Windows line endings: as LF, the notices match byte for byte however git checks
    // them out (.gitattributes keeps dist/dashboard/ on LF), so their recorded SHA-256 holds.
    `${family} (${relative(".", dirname(license)).replaceAll("\\", "/")}/), in fonts/ as base64, unchanged, for the Card studio\n\n${readFileSync(license, "utf8").replaceAll("\r\n", "\n").trim()}\n`,
);
const dashboardFiles = new Map(dashboard.files);
dashboardFiles.set(
  "THIRD-PARTY-LICENSES.txt",
  [
    "Third-party code and fonts in the dashboard's files, with each part's license.\n",
    ...dashboardNotices.parts,
    packageNotice(TAILWIND, "its reset and utility rules compiled into app.css"),
    ...fonts,
    ...studioFonts,
  ].join(RULE),
);
rmSync(DASHBOARD, { recursive: true, force: true });
mkdirSync(DASHBOARD, { recursive: true });
const hashes: Record<string, string> = {};
for (const [name, text] of [...dashboardFiles].sort(([a], [b]) => a.localeCompare(b))) {
  mkdirSync(dirname(join(DASHBOARD, name)), { recursive: true });
  writeFileSync(join(DASHBOARD, name), text);
  hashes[name] = createHash("sha256").update(text).digest("hex");
}
writeFileSync("packages/action/src/dashboard-files.json", `${JSON.stringify(hashes, null, 2)}\n`);
// Each language's logo file in dist/dashboard/logos/, so a run publishes only its data file's languages' (dashboard.ts).
writeFileSync("packages/action/src/dashboard-logos.json", `${JSON.stringify(dashboard.logos, null, 2)}\n`);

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

const bundle = readFileSync(join(DIST, "index.js"), "utf8");
const indexNotices = noticesOf(bundle, "action");
const header = "Third-party code bundled into dist/index.js, with each part's license.\n";
writeFileSync(join(DIST, "THIRD-PARTY-LICENSES.txt"), [header, ...indexNotices.parts].join(RULE));
console.log(
  `Built ${DIST}/index.js with ${indexNotices.packages} package(s), and ${DASHBOARD}/ with ${dashboardFiles.size} file(s) and ${dashboardNotices.packages} package(s).`,
);
