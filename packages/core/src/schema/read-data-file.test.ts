import { describe, expect, test } from "bun:test";
import type { DataFile } from "./data-file.ts";
import type { Issue, Parsed } from "./issues.ts";
import { MAX_DATA_FILE_BYTES, readDataFile } from "./read-data-file.ts";

const activity = {
  commits: 3,
  prsOpened: 1,
  prsMerged: 1,
  reviews: 0,
  issuesOpened: 0,
  linesAdded: 120,
  linesRemoved: 15,
};

function sample(): DataFile {
  return {
    schemaVersion: "0.1.0",
    generatedAt: "2026-12-01T06:00:00Z",
    timezone: "Europe/Berlin",
    settings: {
      privateDetail: "counts",
      sources: ["s1"],
      groups: [{ label: "Personal", privateDetail: "counts" }],
      anonymousRows: ["R_kgDOAbCdEf"],
      namedRepos: [],
      namedOwners: ["octo-cat"],
    },
    repos: [
      { key: "r1", kind: "public", name: "octo-cat/hello.world" },
      { key: "r2", kind: "anonymous", name: "Private project 1" },
    ],
    days: [
      { date: "2026-11-30", group: null, ...activity, languages: [{ name: "TypeScript", added: 120, removed: 15 }] },
      { date: "2026-11-30", group: "Personal", ...activity, languages: [] },
    ],
    repoDays: [{ date: "2026-11-30", repo: "r1", ...activity }],
    months: [{ month: "2026-11", group: null, linesAdded: 120, linesRemoved: 15, languages: [] }],
  };
}

function read(file: unknown): Parsed<DataFile> {
  return readDataFile(JSON.stringify(file));
}

function issuesOf(result: Parsed<unknown>): Issue[] {
  if (result.ok) throw new Error("expected the data file to be refused");
  return result.issues;
}

function paths(file: unknown): string[] {
  return issuesOf(read(file)).map((i) => i.path);
}

describe("readDataFile accepts", () => {
  test("a populated file, unchanged", () => {
    expect(read(sample())).toEqual({ ok: true, value: sample() });
  });

  test("a file with no activity yet", () => {
    const file = { ...sample(), repos: [], days: [], repoDays: [], months: [] };
    expect(read(file).ok).toBe(true);
  });
});

describe("readDataFile refuses a damaged or tampered file", () => {
  test("text that isn't JSON", () => {
    expect(issuesOf(readDataFile("{ not json"))).toEqual([{ path: "", message: "is not valid JSON" }]);
  });

  test("a file larger than the limit, before parsing it", () => {
    const issues = issuesOf(readDataFile(" ".repeat(MAX_DATA_FILE_BYTES + 1)));
    expect(issues).toEqual([{ path: "", message: `is larger than ${MAX_DATA_FILE_BYTES} bytes` }]);
  });

  test.each([
    ["missing", undefined, "is missing or not a version"],
    ["newer", "0.2.0", "is 0.2.0, newer than this version of Tallied reads"],
    ["older", "0.0.9", "is 0.0.9, older than this version of Tallied reads"],
  ])("a schemaVersion that's %s", (_, schemaVersion, message) => {
    expect(issuesOf(read({ ...sample(), schemaVersion }))).toEqual([{ path: "/schemaVersion", message }]);
  });

  test("a field the schema doesn't know", () => {
    expect(issuesOf(read({ ...sample(), emails: ["me@example.com"] })).length).toBeGreaterThan(0);
  });

  test("a row field the schema doesn't know", () => {
    const file = sample();
    const days = [{ ...file.days[0], repoName: "octo-cat/secret-project" }];
    expect(issuesOf(read({ ...file, days })).length).toBeGreaterThan(0);
  });

  test.each([
    ["a negative count", { commits: -1 }],
    ["a fractional count", { commits: 1.5 }],
    ["a count as text", { commits: "3" }],
    ["an impossible date", { date: "2026-13-01" }],
  ])("%s", (_, change) => {
    const file = sample();
    expect(paths({ ...file, days: [{ ...file.days[0], ...change }] }).some((p) => p.startsWith("/days/0"))).toBe(true);
  });

  test("an anonymous repo whose name isn't the anonymous label", () => {
    const file = sample();
    const repos = [{ key: "r2", kind: "anonymous", name: "octo-cat/secret-project" }];
    expect(paths({ ...file, repos, repoDays: [] }).some((p) => p.startsWith("/repos/0"))).toBe(true);
  });

  test("an org node ID in the approved settings", () => {
    const file = sample();
    const settings = { ...file.settings, namedRepos: ["O_kgDOAbCdEf"] };
    expect(paths({ ...file, settings })).toContain("/settings/namedRepos/0");
  });
});

describe("readDataFile refuses rows that don't fit together", () => {
  test("two rows for the same day and group", () => {
    const file = sample();
    expect(paths({ ...file, days: [...file.days, file.days[1]] })).toContain("/days/2");
  });

  test("a row for a group the settings don't list", () => {
    const file = sample();
    const days = [{ ...file.days[1], group: "Studio" }];
    expect(paths({ ...file, days })).toContain("/days/0/group");
  });

  test("a monthly row for a group the settings don't list", () => {
    const file = sample();
    const months = [{ ...file.months[0], group: "Studio" }];
    expect(paths({ ...file, months })).toContain("/months/0/group");
  });

  test("a repo row whose key isn't in repos", () => {
    const file = sample();
    const repoDays = [{ ...file.repoDays[0], repo: "r9" }];
    expect(paths({ ...file, repoDays })).toContain("/repoDays/0/repo");
  });

  test("two repos with the same key, or the same name in different case", () => {
    const file = sample();
    const repos = [
      { key: "r1", kind: "public", name: "octo-cat/hello.world" },
      { key: "r1", kind: "public", name: "Octo-Cat/Hello.World" },
    ];
    expect(paths({ ...file, repos })).toEqual(expect.arrayContaining(["/repos/1/key", "/repos/1/name"]));
  });

  test("the same language twice in one row", () => {
    const file = sample();
    const lang = { name: "TypeScript", added: 1, removed: 0 };
    const days = [{ ...file.days[0], languages: [lang, lang] }];
    expect(paths({ ...file, days })).toContain("/days/0/languages/1");
  });

  test("messages never quote values from the file", () => {
    const file = sample();
    const days = [{ ...file.days[1], group: "secret-client" }];
    const repoDays = [{ ...file.repoDays[0], repo: "r77" }];
    const text = JSON.stringify(issuesOf(read({ ...file, days, repoDays })));
    expect(text).not.toContain("secret-client");
    expect(text).not.toContain("r77");
  });
});
