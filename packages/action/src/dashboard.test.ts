import { afterAll, describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { SCHEMA_VERSION } from "@tallied/core";
import { LANGUAGE_LOGOS } from "@tallied/render-cards";
import FONT_MANIFEST from "../../render-cards/fonts/fonts.json";
import type { LogoNode } from "../../render-cards/src/cards/language-logos.ts";
import {
  DASHBOARD_HASHES,
  DASHBOARD_LOGOS,
  dashboardFiles,
  forLanguages,
  isBuiltDashboardFile,
  MAX_SIGN_IN_ADDRESS,
  publishedPath,
  SIGN_IN_FILE,
  SITE_INDEX,
  signInFile,
} from "./dashboard.ts";
import { readRun } from "./read-run.ts";

const DIST = new URL("../dist/dashboard/", import.meta.url);
const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");

describe("the built dashboard", () => {
  test("dist/dashboard/ holds every file dashboard-files.json lists, each matching its SHA-256", () => {
    const names = Object.keys(DASHBOARD_HASHES);
    expect(names.filter((name) => !/^(fonts|logos)\//.test(name)).sort()).toEqual(
      [
        "THIRD-PARTY-LICENSES.txt",
        "app.css",
        "app.js",
        "backdrop.js",
        "controls.js",
        "fonts.css",
        "help.js",
        "icon.svg",
        "index.html",
        "settings.js",
        "shared.js",
        "site-index.html",
        "studio.js",
        "theme.css",
      ].sort(),
    );
    // The Card studio's fonts: every file render-cards ships, by its SHA-256.
    const fonts = names.filter((name) => name.startsWith("fonts/"));
    // Exactly the SHA-256s fonts.json records, which the studio fetches them by.
    const recorded = Object.values(FONT_MANIFEST.families).flatMap((family) =>
      family.files.map((file: { readonly sha256: string }) => `fonts/${file.sha256}.txt`),
    );
    expect(fonts.sort()).toEqual([...new Set(recorded)].sort());
    // Each decodes to exactly the file its name says.
    for (const name of fonts) {
      const bytes = Buffer.from(readFileSync(new URL(name, DIST), "utf8"), "base64");
      expect([name, createHash("sha256").update(bytes).digest("hex")]).toEqual([name, name.slice(6, -4)]);
    }
    for (const [name, hash] of Object.entries(DASHBOARD_HASHES)) {
      expect([name, sha256(readFileSync(new URL(name, DIST), "utf8"))]).toEqual([name, hash]);
    }
  });

  test("logos/ holds one file per logo dashboard-logos.json lists, each the JSON of a logo render-cards ships", () => {
    const logos = Object.keys(DASHBOARD_HASHES).filter((name) => name.startsWith("logos/"));
    expect(logos.sort()).toEqual([...new Set(Object.values(DASHBOARD_LOGOS).map((h) => `logos/${h}.json`))].sort());
    expect(Object.keys(DASHBOARD_LOGOS).sort()).toEqual(Object.keys(LANGUAGE_LOGOS).sort());
    for (const [language, hash] of Object.entries(DASHBOARD_LOGOS)) {
      const text = readFileSync(new URL(`logos/${hash}.json`, DIST), "utf8");
      expect([language, sha256(text)]).toEqual([language, hash]);
      expect([language, JSON.parse(text)]).toEqual([language, LANGUAGE_LOGOS[language]]);
    }
  });

  test("only help.js carries Help's topics, so a visitor who never opens Help doesn't download them", () => {
    const holding = ["app.js", "shared.js", "studio.js", "settings.js", "help.js", "controls.js", "backdrop.js"].filter(
      (name) => {
        const text = readFileSync(new URL(name, DIST), "utf8");
        // A label of help.tsx's, and a section title of help-topics.ts'.
        return text.includes("You were looking for this") || text.includes("Workflows from before v0.9.0");
      },
    );
    expect(holding).toEqual(["help.js"]);
  });

  test("only settings.js carries tallied.yml's reader and the YAML library", () => {
    // A message the YAML library's parser keeps in its minified code, which no other code has.
    const yaml = "Implicit keys need to be on a single line";
    const holding = ["app.js", "shared.js", "studio.js", "settings.js", "help.js", "controls.js", "backdrop.js"].filter(
      (name) => readFileSync(new URL(name, DIST), "utf8").includes(yaml),
    );
    expect(holding).toEqual(["settings.js"]);
  });

  test("its scripts carry no logo: every logo's drawing stays in logos/", () => {
    const scripts = ["app.js", "shared.js", "studio.js", "settings.js", "help.js", "controls.js", "backdrop.js"].map(
      (name) => readFileSync(new URL(name, DIST), "utf8"),
    );
    // Every path a logo draws, long enough not to turn up by chance.
    const drawings = Object.values(LANGUAGE_LOGOS).flatMap((logo) => {
      const found: string[] = [];
      const walk = (nodes: readonly LogoNode[]) => {
        for (const [, attributes, children] of nodes) {
          if (attributes.d !== undefined) found.push(attributes.d);
          walk(children);
        }
      };
      if (logo.color === "own") walk(logo.art);
      else found.push(logo.path);
      return found.filter((d) => d.length >= 40);
    });
    expect(drawings.length).toBeGreaterThan(100);
    for (const d of drawings) expect(scripts.some((script) => script.includes(d))).toBe(false);
  });

  test("no file has a carriage return, so each matches its SHA-256 however git checks it out (on LF)", () => {
    for (const name of Object.keys(DASHBOARD_HASHES)) {
      expect([name, readFileSync(new URL(name, DIST), "utf8").includes("\r")]).toEqual([name, false]);
    }
  });

  test("its notices carry the license kept for a package that publishes none (react-remove-scroll-bar's)", () => {
    const notices = readFileSync(new URL("THIRD-PARTY-LICENSES.txt", DIST), "utf8");
    const kept = readFileSync(new URL("../licenses/react-remove-scroll-bar-LICENSE", import.meta.url), "utf8").trim();
    expect(kept).toStartWith("MIT License");
    const at = notices.indexOf("react-remove-scroll-bar ");
    expect(at).toBeGreaterThan(-1);
    expect(notices.slice(at)).toContain(kept);
  });

  test("its notices name every package bundled into its scripts, every font and HarfBuzz", () => {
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
      ...Object.keys(FONT_MANIFEST.families),
      "HarfBuzz",
      "Language logos from Simple Icons, devicon and dotnet/brand",
      "cmdk ",
      "@radix-ui/react-dropdown-menu ",
      "react-remove-scroll ",
      "react-remove-scroll-bar ",
      "React Bits' CRTWarp",
      "React Bits' PixelBlast",
      "React Bits' FaultyTerminal",
      "MIT + Commons Clause License Condition v1.0",
    ]) {
      expect([part, notices.includes(part)]).toEqual([part, true]);
    }
  });

  // app.js holds addresses only as text (React's error links, the "Runs on GitHub" link); the policy is what stops it
  // loading from anywhere else. The one outside place it may talk to is api.github.com, where a signed-in owner's
  // Settings reads tallied.yml.
  test("the page loads only from its own site, and talks only to GitHub's API: a strict policy, and no outside address in the page or its styles", () => {
    const html = readFileSync(new URL("index.html", DIST), "utf8");
    const policy = /http-equiv="Content-Security-Policy"\s+content="([^"]*)"/.exec(html)?.[1];
    expect(policy).toBe(
      "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; img-src 'self' blob:; font-src data:; connect-src 'self' https://api.github.com; base-uri 'none'; form-action 'none'",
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

describe("the site's root page", () => {
  const page = readFileSync(new URL(SITE_INDEX.built, DIST), "utf8");

  test("opens the dashboard at once, with a link for a browser that doesn't follow the refresh", () => {
    expect(page).toContain('<meta http-equiv="refresh" content="0; url=dashboard/" />');
    expect(page).toContain('<a href="dashboard/">Open the dashboard</a>');
  });

  test("runs no script and loads nothing but its icon from the site", () => {
    expect(page).not.toContain("<script");
    expect(page).toContain("default-src 'none'; img-src 'self'");
  });

  test("is published at the site's root, and every other file under dashboard/", () => {
    expect(publishedPath(SITE_INDEX.built)).toBe("index.html");
    expect(publishedPath("index.html")).toBe("dashboard/index.html");
    expect(publishedPath("app.js")).toBe("dashboard/app.js");
  });
});

describe("forLanguages", () => {
  const logos = { Rust: "a".repeat(64), "Rust (2)": "a".repeat(64), Go: "b".repeat(64) };
  const files = [
    { path: "dashboard/app.js", text: "" },
    { path: `dashboard/logos/${"a".repeat(64)}.json`, text: "" },
    { path: `dashboard/logos/${"b".repeat(64)}.json`, text: "" },
    { path: "index.html", text: "" },
  ];
  const paths = (languages: string[]) => forLanguages(files, new Set(languages), logos).map((f) => f.path);

  test("keeps every file but the logos, and only the logos of the languages named", () => {
    expect(paths(["Rust", "TypeScript"])).toEqual([
      "dashboard/app.js",
      `dashboard/logos/${"a".repeat(64)}.json`,
      "index.html",
    ]);
    expect(paths(["Go", "Rust (2)"])).toEqual(files.map((f) => f.path));
  });

  test("keeps no logo for a data file with no languages", () => {
    expect(paths([])).toEqual(["dashboard/app.js", "index.html"]);
  });

  test("a run publishes the logos of the languages its data file names, and no others", async () => {
    const logoFile = (language: string) => {
      const hash = DASHBOARD_LOGOS[language];
      if (hash === undefined) throw new Error(`the build wrote no ${language} logo`);
      return { path: `dashboard/logos/${hash}.json`, text: readFileSync(new URL(`logos/${hash}.json`, DIST), "utf8") };
    };
    const typescript = logoFile("TypeScript");
    const rust = logoFile("Rust");
    const day = {
      date: "2026-12-01",
      repo: "R_kgDOpublic1",
      commits: 2,
      prsOpened: 0,
      prsMerged: 0,
      reviews: 0,
      issuesOpened: 0,
      linesAdded: 10,
      linesRemoved: 1,
      importedAdded: 0,
      importedRemoved: 0,
      languages: [{ name: "TypeScript", added: 10, removed: 1 }],
      commitHours: { "9": 2 },
      commitTypes: { feat: 2 },
      commitSizes: [1, 0, 0, 0, 0, 0],
      subjectLengths: [1, 0, 0, 0, 0],
      commitTimes: [Date.parse("2026-12-01T09:00:00Z"), Date.parse("2026-12-01T09:20:00Z")],
    };
    const result = await readRun({
      configText: [
        `schemaVersion: ${SCHEMA_VERSION}`,
        "sources:",
        "  - label: s1",
        "    kind: github",
        "    secret: TALLIED_SOURCE_1",
      ].join("\n"),
      configName: "stats/tallied.yml",
      now: new Date("2026-12-02T06:00:00Z"),
      talliedOwner: "octo-cat",
      approved: undefined,
      approveWidening: true,
      activity: {
        repos: [{ id: "R_kgDOpublic1", name: "octo-cat/tool", private: false, groups: ["All"] }],
        days: [day],
      },
      dashboard: [typescript, rust],
    });
    const published = result.ok ? result.files.map((f) => f.path) : result.problems;
    expect(published).toContain(typescript.path);
    expect(published).not.toContain(rust.path);
  });

  test("a run publishes the dashboard without the logos of languages its data file doesn't name", async () => {
    const [language, hash] = Object.entries(DASHBOARD_LOGOS)[0] ?? [];
    if (hash === undefined) throw new Error("the build wrote no logos");
    const logo = {
      path: `dashboard/logos/${hash}.json`,
      text: readFileSync(new URL(`logos/${hash}.json`, DIST), "utf8"),
    };
    const result = await readRun({
      configText: [
        `schemaVersion: ${SCHEMA_VERSION}`,
        "sources:",
        "  - label: s1",
        "    kind: github",
        "    secret: TALLIED_SOURCE_1",
      ].join("\n"),
      configName: "stats/tallied.yml",
      now: new Date("2026-12-02T06:00:00Z"),
      talliedOwner: "octo-cat",
      approved: undefined,
      approveWidening: true,
      activity: { repos: [], days: [] },
      dashboard: [{ path: "dashboard/index.html", text: readFileSync(new URL("index.html", DIST), "utf8") }, logo],
    });
    const published = result.ok ? result.files.map((f) => f.path) : result.problems;
    expect(published).toContain("dashboard/index.html");
    expect([language, published.includes(logo.path)]).toEqual([language, false]);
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

  test("the root page matches only at the site's root", () => {
    const root = { [SITE_INDEX.built]: sha256("<p>") };
    expect(isBuiltDashboardFile({ path: "index.html", text: "<p>" }, root)).toBe(true);
    expect(isBuiltDashboardFile({ path: "index.html", text: "<p> " }, root)).toBe(false);
    expect(isBuiltDashboardFile({ path: "dashboard/site-index.html", text: "<p>" }, root)).toBe(false);
    expect(isBuiltDashboardFile({ path: "cards/index.html", text: "<p>" }, root)).toBe(false);
    // No other root file is skipped, even one the hashes list.
    expect(isBuiltDashboardFile({ path: "site-index.html", text: "<p>" }, root)).toBe(false);
    expect(
      isBuiltDashboardFile({ path: "tallied.json", text: "<p>" }, { ...root, "tallied.json": sha256("<p>") }),
    ).toBe(false);
    // A hash the list only inherits never matches, even one that would.
    const inherited: Record<string, string> = Object.create({ "x.js": sha256("x") });
    expect(isBuiltDashboardFile({ path: "dashboard/x.js", text: "x" }, inherited)).toBe(false);
    // The dashboard's own page isn't the root page, though both are index.html where they're published.
    expect(isBuiltDashboardFile({ path: "index.html", text: "built" }, { "index.html": sha256("built") })).toBe(false);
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

  test("returns the root page at the site's root", async () => {
    const { dir, url } = folder();
    writeFileSync(join(dir, "a.js"), "a");
    writeFileSync(join(dir, SITE_INDEX.built), "<a>");
    expect(await dashboardFiles(url, { "a.js": sha256("a"), [SITE_INDEX.built]: sha256("<a>") })).toEqual({
      files: [
        { path: "dashboard/a.js", text: "a" },
        { path: "index.html", text: "<a>" },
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

  test("a changed root page publishes no dashboard, its warning naming it where it's published", async () => {
    const { dir, url } = folder();
    writeFileSync(join(dir, SITE_INDEX.built), "<a> changed");
    expect(await dashboardFiles(url, { [SITE_INDEX.built]: sha256("<a>") })).toEqual({
      files: [],
      warning: "The dashboard wasn't published: index.html differs from the Action's build.",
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
    expect(read.files.map((f) => f.path).sort()).toEqual(Object.keys(DASHBOARD_HASHES).map(publishedPath).sort());
  });
});

describe("the leak test and the dashboard", () => {
  // "react" is a word in the built bundle (React itself is in shared.js): a private repo named react would match it, so the exact copy is skipped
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
      dashboard: [{ path: "dashboard/shared.js", text }],
    });
  const built = readFileSync(new URL("shared.js", DIST), "utf8");

  test("the built bundle holds the word, so the check below means something", () => {
    expect(/\breact\b/i.test(built)).toBe(true);
  });

  test("an exact copy of the built dashboard is published, not scanned", async () => {
    const result = await run(built);
    expect(result.ok ? result.files.map((f) => f.path) : result.problems).toContain("dashboard/shared.js");
  });

  test("a changed copy is scanned like any other file, and the private name stops the run", async () => {
    const result = await run(`${built}\n`);
    expect(result.ok ? [] : result.problems).toContain("Leak test: private-repo-name in dashboard/shared.js:1");
  });

  // The root page names dashboard/: a private repo named dashboard would match it, so it's skipped only as an exact copy.
  const rootRun = (text: string) =>
    readRun({
      configText,
      configName: "stats/tallied.yml",
      now: new Date("2026-12-02T06:00:00Z"),
      talliedOwner: "octo-cat",
      approved: undefined,
      approveWidening: true,
      activity: {
        repos: [{ id: "R_kgDOdashb01", name: "octo-cat/dashboard", private: true, groups: ["All"] }],
        days: [],
      },
      dashboard: [{ path: "index.html", text }],
    });
  const rootPage = readFileSync(new URL(SITE_INDEX.built, DIST), "utf8");

  test("the root page's exact copy is published, not scanned, though it names a private repo's name", async () => {
    expect(/\bdashboard\b/i.test(rootPage)).toBe(true);
    const result = await rootRun(rootPage);
    expect(result.ok ? result.files.map((f) => f.path) : result.problems).toContain("index.html");
  });

  test("a changed root page is scanned, and the private name stops the run", async () => {
    const result = await rootRun(`${rootPage}\n`);
    expect(result.ok ? [] : result.problems).toContainEqual(
      expect.stringMatching(/^Leak test: private-repo-name in index\.html:/),
    );
  });
});

describe("where the dashboard signs in", () => {
  test("publishes the sign-in Worker's address when TALLIED_SIGN_IN_URL names one", () => {
    expect(signInFile("https://tallied-sign-in.octo-cat.workers.dev")).toEqual({
      file: { path: SIGN_IN_FILE, text: '{"url":"https://tallied-sign-in.octo-cat.workers.dev"}\n' },
    });
    // A trailing slash and spaces around it are the same address.
    expect(signInFile("  https://tallied-sign-in.octo-cat.workers.dev/ ").file.text).toBe(
      '{"url":"https://tallied-sign-in.octo-cat.workers.dev"}\n',
    );
    expect(SIGN_IN_FILE).toBe("dashboard/sign-in.json");
    // The default port is no port at all: the parser drops it, and the plain address is published.
    expect(signInFile("https://tallied-sign-in.octo-cat.workers.dev:443").file.text).toBe(
      '{"url":"https://tallied-sign-in.octo-cat.workers.dev"}\n',
    );
  });

  // The dashboard asks for the file on every visit, so a site without sign-in publishes an empty one rather than none.
  const EMPTY = { path: SIGN_IN_FILE, text: "{}\n" };

  test("publishes the empty file, and says nothing, when the variable isn't set", () => {
    expect(signInFile(undefined)).toEqual({ file: EMPTY });
    expect(signInFile("")).toEqual({ file: EMPTY });
    expect(signInFile("   ")).toEqual({ file: EMPTY });
  });

  test("publishes the empty file, with a warning, for anything but a plain https address", () => {
    for (const value of [
      "http://tallied-sign-in.octo-cat.workers.dev",
      "https://user:pass@tallied-sign-in.octo-cat.workers.dev",
      "https://tallied-sign-in.octo-cat.workers.dev/login",
      "https://tallied-sign-in.octo-cat.workers.dev/?x=1",
      "https://tallied-sign-in.octo-cat.workers.dev/#x",
      "javascript:alert(1)",
      "not an address",
      `https://${"a".repeat(200)}.workers.dev`,
      // An empty query or fragment parses away; the text still isn't a plain address.
      "https://tallied-sign-in.octo-cat.workers.dev/?",
      "https://tallied-sign-in.octo-cat.workers.dev/#",
      // A workers.dev address never has a port.
      "https://tallied-sign-in.octo-cat.workers.dev:8443",
    ]) {
      const result = signInFile(value);
      expect([value, result.file]).toEqual([value, EMPTY]);
      expect(result.warning).toContain("TALLIED_SIGN_IN_URL");
      // The warning never repeats the value, which could be anything.
      expect(result.warning).not.toContain(value);
    }
  });

  test("takes an address up to the length limit, measured as published", () => {
    expect(MAX_SIGN_IN_ADDRESS).toBe(200);
    // "https://" and ".dev" around the host: an origin of exactly the limit, and one past it.
    const origin = (length: number) => `https://${"a".repeat(length - "https://".length - ".dev".length)}.dev`;
    expect(origin(200).length).toBe(200);
    expect(signInFile(origin(200)).file.text).toBe(`${JSON.stringify({ url: origin(200) })}\n`);
    const tooLong = signInFile(origin(201));
    expect(tooLong.file).toEqual(EMPTY);
    expect(tooLong.warning).toContain("TALLIED_SIGN_IN_URL");
    expect(tooLong.warning).not.toContain(origin(201));
    // What's measured is what's published: a trailing slash past the limit is fine.
    expect(signInFile(`${origin(200)}/`).file.text).toBe(`${JSON.stringify({ url: origin(200) })}\n`);
  });
});
