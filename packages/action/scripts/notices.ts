// The license notices for the npm packages Bun bundles and the third-party files kept in this repo (VENDORED, INLINED),
// shared by the Action's build (scripts/build.ts) and the setup command's (packages/create-tallied/scripts/build.ts). Bun marks each bundled module with a `// <path>` comment; a
// package's path starts with its folder in node_modules, and each folder's license file goes into the notices. A
// bundle with a module that's neither a package nor the bundle's own stops the build, so nothing ships uncredited.

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Third-party files kept in this repo rather than installed, each with the license file that covers it. Each must be in
 * the bundle it's for (the Action's, unless `dashboard` says the dashboard's), so its notice is never left out.
 */
export const VENDORED: readonly {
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
export const INLINED = [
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

/**
 * License files for npm packages that publish none, kept in this repo from each package's own repository, by package
 * name: react-remove-scroll-bar (MIT, which Radix's menus and popover bundle) has its LICENSE on GitHub only, kept
 * from github.com/theKashey/react-remove-scroll-bar at commit 7301c160fda44cb8cf2b9fdfde61efad35736196 (the latest to
 * change it).
 */
export const MISSING_LICENSES: Readonly<Record<string, string>> = {
  "react-remove-scroll-bar": "packages/action/licenses/react-remove-scroll-bar-LICENSE",
};

/** An npm package's notice from its folder: name, version and license, then its license file, with `note` if given. */
export function packageNotice(folder: string, note?: string): string {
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
 * The notices of every npm package in a bundle's text, and how many there are. `isOwn` says which other module
 * comments are the bundle's own code; any other module stops the build.
 */
export function packageNotices(
  bundle: string,
  isOwn: (path: string) => boolean,
): { readonly notices: string[]; readonly packages: number } {
  // Bun marks each bundled module with a `// <path>` comment; a package's path starts with its folder in node_modules.
  const PACKAGE = /^\/\/ (node_modules\/\.bun\/[^/]+\/node_modules\/(?:@[^/]+\/)?[^/]+)\//gm;
  const folders = [...new Set([...bundle.matchAll(PACKAGE)].map((m) => m[1] ?? ""))].sort();
  // Every module comment under node_modules must name a package, so a change in Bun's comments or the install layout
  // fails the build instead of leaving a package's notice out.
  const moduleComments = bundle.match(/^\/\/ node_modules\//gm)?.length ?? 0;
  const packageComments = [...bundle.matchAll(PACKAGE)].length;
  // Every bundle this builds holds core's yaml and typebox, so finding no package at all means the comments changed.
  if (moduleComments !== packageComments || folders.length === 0) {
    console.error(`${moduleComments - packageComments} bundled module(s) under node_modules don't name a package.`);
    process.exit(1);
  }
  // Every other module must be the bundle's own: anything else, such as a polyfill Bun bundles for a Node built-in
  // (its comment is `// node:crypto`), has no notice here, so it fails the build rather than ship uncredited, and a
  // browser bundle that reaches Node-only code is caught.
  const foreign = [...bundle.matchAll(/^\/\/ (\S+)$/gm)]
    .map((m) => m[1] ?? "")
    .filter((path) => !path.startsWith("node_modules/") && !isOwn(path));
  if (foreign.length > 0) {
    console.error(`Bundled module(s) with no notice, neither a package nor the bundle's own: ${[...new Set(foreign)]}`);
    process.exit(1);
  }
  return { notices: folders.map((folder) => packageNotice(folder)), packages: folders.length };
}
