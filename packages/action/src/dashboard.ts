// The dashboard a run publishes at dashboard/ beside tallied.json and cards/: the files the Action's build wrote to
// dist/dashboard/, the same for every user, with no data in them (the page reads tallied.json when someone views it).
//
// The leak test scans every file a run publishes for private names, except the dashboard's exact copies. The dashboard's code, a minified bundle of React
// and Tallied's own modules, holds thousands of ordinary words, any of which could match a short private repo name
// ("api", "web") and stop runs for no reason. So the leak test skips a dashboard file only when its SHA-256 matches the
// one the Action's build recorded in dashboard-files.json, which the bundle carries; any other or changed file is
// scanned like every other output. tallied.json, which the dashboard shows, is always scanned.
//
// A missing or changed file isn't published, and the run says so as a warning: the dashboard is optional, so a broken
// Action checkout never stops a run.

import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import type { OutputFile } from "@tallied/core";
import HASHES from "./dashboard-files.json" with { type: "json" };
import { errorKind } from "./error-kind.ts";

/** Where the dashboard goes, in out-dir and on the Pages site. */
export const DASHBOARD_DIR = "dashboard";

const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");

/** The dashboard's files as the build recorded them, by name in dist/dashboard/. */
export const DASHBOARD_HASHES: Readonly<Record<string, string>> = HASHES;

/** Whether `file` is one of the dashboard's files exactly as the Action's build wrote it, so the leak test skips it. */
export function isBuiltDashboardFile(
  file: OutputFile,
  hashes: Readonly<Record<string, string>> = DASHBOARD_HASHES,
): boolean {
  const prefix = `${DASHBOARD_DIR}/`;
  if (!file.path.startsWith(prefix)) return false;
  const expected = hashes[file.path.slice(prefix.length)];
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
        warning: `The dashboard wasn't published: ${DASHBOARD_DIR}/${name} ${missing ? "is missing from the Action" : `couldn't be read${errorKind(error)}`}.`,
      };
    }
    const file = { path: `${DASHBOARD_DIR}/${name}`, text };
    if (!isBuiltDashboardFile(file, hashes)) {
      return {
        files: [],
        warning: `The dashboard wasn't published: ${DASHBOARD_DIR}/${name} differs from the Action's build.`,
      };
    }
    files.push(file);
  }
  return { files };
}
