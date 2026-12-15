// The license notices for the npm packages Bun bundles, shared by the Action's build (scripts/build.ts) and the setup
// command's (packages/create-tallied/scripts/build.ts). Bun marks each bundled module with a `// <path>` comment; a
// package's path starts with its folder in node_modules, and each folder's license file goes into the notices. A
// bundle with a module that's neither a package nor the bundle's own stops the build, so nothing ships uncredited.

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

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
