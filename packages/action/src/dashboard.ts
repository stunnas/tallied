// The dashboard a run publishes at dashboard/ beside tallied.json and cards/: the files the Action's build wrote to
// dist/dashboard/, the same for every user, with no data in them (the page reads tallied.json when someone views it).
// One of them, site-index.html, goes to the site's root as index.html instead, so the site's own address opens the
// dashboard.
//
// The leak test scans every file a run publishes for private names, except the dashboard's exact copies. The dashboard's code, a minified bundle of React
// and Tallied's own modules, holds thousands of ordinary words, any of which could match a short private repo name
// ("api", "web") and stop runs for no reason. So the leak test skips a dashboard file only when its SHA-256 matches the
// one the Action's build recorded in dashboard-files.json, which the bundle carries; any other or changed file is
// scanned like every other output. tallied.json, which the dashboard shows, is always scanned. The root page
// (site-index.html) isn't minified, but it names dashboard/, so a private repo named dashboard would match it: it too
// is skipped only as an exact copy, and only at the site's root.
//
// A missing or changed file isn't published, and the run says so as a warning: the dashboard is optional, so a broken
// Action checkout never stops a run.
//
// Of the language logos in logos/ (one file each, for the Card studio), a run publishes only those of the languages its
// data file names (forLanguages), so a site carries no logo its owner's cards could never draw.
//
// Where the dashboard signs in: a run that publishes the dashboard also publishes dashboard/sign-in.json beside it
// (signInFile), which the dashboard's Sign in reads: the user's sign-in Worker's address when the TALLIED_SIGN_IN_URL
// variable names one, and an empty object otherwise, so a site without sign-in still answers the dashboard's request
// rather than with a 404 its visitors' consoles would show. The address is public anyway, as the sign-in App's
// callback; it's checked to be a plain https address, and scanned by the leak test like any file.

import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import type { OutputFile } from "@tallied/core";
import HASHES from "./dashboard-files.json" with { type: "json" };
import LOGOS from "./dashboard-logos.json" with { type: "json" };
import { errorKind } from "./error-kind.ts";

/** Where the dashboard goes, in out-dir and on the Pages site. */
export const DASHBOARD_DIR = "dashboard";

/** The built page a run publishes at the site's root, and where it goes there. */
export const SITE_INDEX = { built: "site-index.html", published: "index.html" } as const;

const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");

/** Where a run publishes a file of dist/dashboard/: under dashboard/, but for the site's root page. */
export function publishedPath(name: string): string {
  return name === SITE_INDEX.built ? SITE_INDEX.published : `${DASHBOARD_DIR}/${name}`;
}

/** Which file of dist/dashboard/ a published path is, or undefined for a path no dashboard file is published at. */
function builtName(path: string): string | undefined {
  if (path === SITE_INDEX.published) return SITE_INDEX.built;
  const prefix = `${DASHBOARD_DIR}/`;
  if (!path.startsWith(prefix)) return undefined;
  const name = path.slice(prefix.length);
  // The root page is published only at the root.
  return name === SITE_INDEX.built ? undefined : name;
}

/** Each language's logo file in logos/, by its SHA-256, by language name, as the build recorded them. */
export const DASHBOARD_LOGOS: Readonly<Record<string, string>> = LOGOS;

/** The logo files in logos/ for a data file that names `languages`, as paths a run publishes them at. */
function logoPaths(languages: ReadonlySet<string>, logos: Readonly<Record<string, string>>): Set<string> {
  const paths = new Set<string>();
  for (const language of languages) {
    const hash = Object.hasOwn(logos, language) ? logos[language] : undefined;
    if (hash !== undefined) paths.add(publishedPath(`logos/${hash}.json`));
  }
  return paths;
}

/** `files` without the logos of languages a data file naming `languages` doesn't name. */
export function forLanguages(
  files: readonly OutputFile[],
  languages: ReadonlySet<string>,
  logos: Readonly<Record<string, string>> = DASHBOARD_LOGOS,
): OutputFile[] {
  const kept = logoPaths(languages, logos);
  return files.filter((file) => !file.path.startsWith(`${DASHBOARD_DIR}/logos/`) || kept.has(file.path));
}

/** The dashboard's files as the build recorded them, by name in dist/dashboard/. */
export const DASHBOARD_HASHES: Readonly<Record<string, string>> = HASHES;

/**
 * Whether `file` is one of the dashboard's files exactly as the Action's build wrote it, at the path a run publishes
 * it at, so the leak test skips it.
 */
export function isBuiltDashboardFile(
  file: OutputFile,
  hashes: Readonly<Record<string, string>> = DASHBOARD_HASHES,
): boolean {
  const name = builtName(file.path);
  const expected = name !== undefined && Object.hasOwn(hashes, name) ? hashes[name] : undefined;
  return expected !== undefined && sha256(file.text) === expected;
}

/** The dashboard's files from `dir`, each checked against its recorded SHA-256; a warning for any missing or changed. */
export async function dashboardFiles(
  dir: URL,
  hashes: Readonly<Record<string, string>> = DASHBOARD_HASHES,
): Promise<{ readonly files: OutputFile[]; readonly warning?: string }> {
  const files: OutputFile[] = [];
  for (const name of Object.keys(hashes).sort()) {
    let text: string;
    try {
      text = await readFile(new URL(name, dir), "utf8");
    } catch (error) {
      const missing = (error as NodeJS.ErrnoException | undefined)?.code === "ENOENT";
      return {
        files: [],
        warning: `The dashboard wasn't published: ${publishedPath(name)} ${missing ? "is missing from the Action" : `couldn't be read${errorKind(error)}`}.`,
      };
    }
    const file = { path: publishedPath(name), text };
    if (!isBuiltDashboardFile(file, hashes)) {
      return {
        files: [],
        warning: `The dashboard wasn't published: ${publishedPath(name)} differs from the Action's build.`,
      };
    }
    files.push(file);
  }
  return { files };
}

/** Where a run publishes the sign-in Worker's address, beside the dashboard's own files. */
export const SIGN_IN_FILE = `${DASHBOARD_DIR}/sign-in.json`;

/** The longest Worker address published: far longer than any workers.dev address, short enough to read at a glance. */
export const MAX_SIGN_IN_ADDRESS = 200;

/** The sign-in file of a site without sign-in: no Worker, so the dashboard offers no Sign in. */
const NO_SIGN_IN: OutputFile = { path: SIGN_IN_FILE, text: "{}\n" };

/**
 * The sign-in file for the Worker at `address` (the TALLIED_SIGN_IN_URL variable): its address when it's a plain https
 * address (just a scheme and a host, up to MAX_SIGN_IN_ADDRESS characters); the empty file when it's unset, and also,
 * with a warning that never repeats the value, when it's anything else.
 */
export function signInFile(address: string | undefined): { readonly file: OutputFile; readonly warning?: string } {
  const value = (address ?? "").trim();
  if (value === "") return { file: NO_SIGN_IN };
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return { file: NO_SIGN_IN, warning: "TALLIED_SIGN_IN_URL isn't an address, so the dashboard offers no Sign in." };
  }
  if (
    url.protocol !== "https:" ||
    url.username !== "" ||
    url.password !== "" ||
    url.search !== "" ||
    url.hash !== "" ||
    url.pathname !== "/" ||
    url.port !== "" ||
    // An empty query or fragment parses away, so the text itself is checked too.
    /[?#]/.test(value) ||
    url.origin.length > MAX_SIGN_IN_ADDRESS
  ) {
    return {
      file: NO_SIGN_IN,
      warning:
        "TALLIED_SIGN_IN_URL isn't a plain https address (such as https://tallied-sign-in.<you>.workers.dev), so the dashboard offers no Sign in.",
    };
  }
  return { file: { path: SIGN_IN_FILE, text: `${JSON.stringify({ url: url.origin })}\n` } };
}
