import { afterAll, describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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
      ["THIRD-PARTY-LICENSES.txt", "app.css", "app.js", "fonts.css", "icon.svg", "index.html", "theme.css"].sort(),
    );
    for (const [name, hash] of Object.entries(DASHBOARD_HASHES)) {
      expect([name, sha256(readFileSync(new URL(name, DIST), "utf8"))]).toEqual([name, hash]);
    }
  });

  test("its notices name every package bundled into app.js and every embedded font", () => {
    const notices = readFileSync(new URL("THIRD-PARTY-LICENSES.txt", DIST), "utf8");
    for (const part of [
      "react ",
      "react-dom ",
      "scheduler ",
      "typebox ",
      "yaml ",
      "tailwindcss ",
      "Bricolage Grotesque",
      "Geist (",
      "Geist Mono",
    ]) {
      expect([part, notices.includes(part)]).toEqual([part, true]);
    }
  });

  // app.js holds addresses only as text (React's error links, the "Runs on GitHub" link); the policy is what stops it
  // loading from anywhere else.
  test("the page loads only from its own site: a strict policy, and no outside address in the page or its styles", () => {
    const html = readFileSync(new URL("index.html", DIST), "utf8");
    const policy = /http-equiv="Content-Security-Policy"\s+content="([^"]*)"/.exec(html)?.[1];
    expect(policy).toBe(
      "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src data:; connect-src 'self'; base-uri 'none'; form-action 'none'",
    );
    expect(/\b(?:src|href)\s*=\s*["']?(?:https?:)?\/\//i.test(html)).toBe(false);
    // Every url() in the styles is a data: URL, and none imports another stylesheet. (app.css starts with Tailwind's
    // license banner, whose address is only text in a comment.)
    for (const name of ["app.css", "theme.css", "fonts.css"]) {
      const css = readFileSync(new URL(name, DIST), "utf8");
      const urls = [...css.matchAll(/url\(\s*["']?([^"')\s]*)/g)].map((m) => m[1] ?? "");
      expect([name, urls.filter((u) => !u.startsWith("data:"))]).toEqual([name, []]);
      expect([name, css.includes("@import")]).toEqual([name, false]);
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
  const made: string[] = [];
  afterAll(() => {
    for (const dir of made) rmSync(dir, { recursive: true, force: true });
  });
  const folder = () => {
    const dir = mkdtempSync(join(tmpdir(), "tallied-dashboard-"));
    made.push(dir);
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

  test("a file that's there but can't be read says so, by its error's kind and never its message", async () => {
    const { dir, url } = folder();
    writeFileSync(join(dir, "a.js"), "a");
    mkdirSync(join(dir, "index.html"));
    expect(await dashboardFiles(url, hashes)).toEqual({
      files: [],
      warning: "The dashboard wasn't published: dashboard/index.html couldn't be read (Error).",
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
