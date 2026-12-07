import { describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { SCHEMA_VERSION } from "@tallied/core";
import { DASHBOARD_HASHES, dashboardFiles, isBuiltDashboardFile } from "./dashboard.ts";
import { readRun } from "./read-run.ts";

const DIST = new URL("../dist/dashboard/", import.meta.url);
const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");

describe("the built dashboard", () => {
  test("dist/dashboard/ holds every file dashboard-files.json lists, each matching its SHA-256", () => {
    expect(Object.keys(DASHBOARD_HASHES).sort()).toEqual(
      ["THIRD-PARTY-LICENSES.txt", "app.css", "app.js", "fonts.css", "index.html", "theme.css"].sort(),
    );
    for (const [name, hash] of Object.entries(DASHBOARD_HASHES)) {
      expect([name, sha256(readFileSync(new URL(name, DIST), "utf8"))]).toEqual([name, hash]);
    }
  });

  test("the page loads only from its own site: a strict policy, and no outside address in the page or its styles", () => {
    const html = readFileSync(new URL("index.html", DIST), "utf8");
    expect(html).toContain("default-src 'none'; script-src 'self'");
    for (const name of ["index.html", "app.css", "theme.css", "fonts.css"]) {
      expect([name, /\bhttps?:/.test(readFileSync(new URL(name, DIST), "utf8"))]).toEqual([name, false]);
    }
  });
});

describe("isBuiltDashboardFile", () => {
  const hashes = { "app.js": sha256("built") };
  test("only an exact copy, under dashboard/, matches", () => {
    expect(isBuiltDashboardFile({ path: "dashboard/app.js", text: "built" }, hashes)).toBe(true);
    expect(isBuiltDashboardFile({ path: "dashboard/app.js", text: "built " }, hashes)).toBe(false);
    expect(isBuiltDashboardFile({ path: "cards/app.js", text: "built" }, hashes)).toBe(false);
    expect(isBuiltDashboardFile({ path: "dashboard/other.js", text: "built" }, hashes)).toBe(false);
  });
});

describe("dashboardFiles", () => {
  const folder = () => {
    const dir = mkdtempSync(join(tmpdir(), "tallied-dashboard-"));
    return { dir, url: pathToFileURL(`${dir}/`) };
  };
  const hashes = { "a.js": sha256("a"), "index.html": sha256("<p>") };

  test("reads every listed file and returns them under dashboard/", async () => {
    const { dir, url } = folder();
    writeFileSync(join(dir, "a.js"), "a");
    writeFileSync(join(dir, "index.html"), "<p>");
    expect(await dashboardFiles(url, hashes)).toEqual({
      files: [
        { path: "dashboard/a.js", text: "a" },
        { path: "dashboard/index.html", text: "<p>" },
      ],
    });
  });

  test("a missing or changed file publishes no dashboard, with a warning naming it", async () => {
    const { dir, url } = folder();
    writeFileSync(join(dir, "a.js"), "a");
    expect(await dashboardFiles(url, hashes)).toEqual({
      files: [],
      warning: "The dashboard wasn't published: dashboard/index.html is missing from the Action.",
    });
    writeFileSync(join(dir, "index.html"), "<p>changed");
    expect(await dashboardFiles(url, hashes)).toEqual({
      files: [],
      warning: "The dashboard wasn't published: dashboard/index.html differs from the Action's build.",
    });
  });

  test("the Action's own build reads in full", async () => {
    const read = await dashboardFiles(DIST);
    expect(read.warning).toBeUndefined();
    expect(read.files.map((f) => f.path).sort()).toEqual(
      Object.keys(DASHBOARD_HASHES)
        .map((n) => `dashboard/${n}`)
        .sort(),
    );
  });
});

describe("the leak test and the dashboard", () => {
  // "react" is a word in the built bundle: a private repo named react would match it, so the exact copy is skipped
  // and a changed copy is scanned.
  const configText = [
    `schemaVersion: ${SCHEMA_VERSION}`,
    "sources:",
    "  - label: s1",
    "    kind: github",
    "    secret: TALLIED_SOURCE_1",
  ].join("\n");
  const run = (text: string) =>
    readRun({
      configText,
      configName: "stats/tallied.yml",
      now: new Date("2026-12-02T06:00:00Z"),
      talliedOwner: "octo-cat",
      approved: undefined,
      approveWidening: true,
      activity: { repos: [{ id: "R_kgDOreact01", name: "octo-cat/react", private: true, groups: ["All"] }], days: [] },
      dashboard: [{ path: "dashboard/app.js", text }],
    });
  const built = readFileSync(new URL("app.js", DIST), "utf8");

  test("the built bundle holds the word, so the check below means something", () => {
    expect(/\breact\b/i.test(built)).toBe(true);
  });

  test("an exact copy of the built dashboard is published, not scanned", async () => {
    const result = await run(built);
    expect(result.ok ? result.files.map((f) => f.path) : result.problems).toContain("dashboard/app.js");
  });

  test("a changed copy is scanned like any other file, and the private name stops the run", async () => {
    const result = await run(`${built}\n`);
    expect(result.ok ? [] : result.problems).toContain("Leak test: private-repo-name in dashboard/app.js:1");
  });
});
