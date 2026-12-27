import { describe, expect, test } from "bun:test";
import type { DataFile } from "./data-file.ts";
import type { Issue, Parsed } from "./issues.ts";
import { type DataFileRead, MAX_DATA_FILE_BYTES, readDataFile } from "./read-data-file.ts";

const activity = {
  commits: 3,
  prsOpened: 1,
  prsMerged: 1,
  reviews: 0,
  issuesOpened: 0,
  linesAdded: 120,
  linesRemoved: 15,
  importedAdded: 0,
  importedRemoved: 0,
};

// The one merged PR took under an hour.
const style = {
  prMergeHours: { "0": 1 },
  commitHours: { "10": 3 },
  commitTypes: { feat: 2, none: 1 },
  commitSizes: [1, 2, 0, 0, 0, 0],
  subjectLengths: [1, 1, 0, 0, 0],
  sessions: 1,
  sessionMinutes: 45,
  sessionLengths: [0, 1, 0, 0],
};

const REPO_ID = "R_kgDOAbCdEf";

function sample(): DataFile {
  return {
    schemaVersion: "0.13.0",
    generatedAt: "2026-12-01T06:00:00Z",
    timezone: "Europe/Berlin",
    timezoneSet: true,
    settings: {
      sources: [{ label: "s1", kind: "github", secret: "TALLIED_SOURCE_1" }],
      groups: [{ label: "Personal" }],
      anonymousRows: [{ id: REPO_ID, number: 1, show: "everything" }],
      privateGroups: [{ label: "Personal", fingerprint: "0123456789abcdef" }],
      retiredNumbers: [],
      namedRepos: [],
      namedOwners: ["octo-cat"],
      showCount: false,
      firstReviewTimes: false,
      splitCard: false,
      contributionsElsewhere: false,
    },
    repos: [
      { key: "r1", kind: "public", name: "octo-cat/hello.world" },
      { key: "r2", kind: "anonymous", name: "Private project 1" },
    ],
    days: [
      {
        date: "2026-11-30",
        group: null,
        ...activity,
        ...style,
        languages: [{ name: "TypeScript", added: 120, removed: 15 }],
      },
      { date: "2026-11-30", group: "Personal", ...activity, ...style, languages: [] },
    ],
    repoDays: [{ date: "2026-11-30", repo: "r1", ...activity, ...style }],
  };
}

function read(file: unknown): DataFileRead {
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
    expect(read({ ...sample(), repos: [], days: [], repoDays: [] }).ok).toBe(true);
  });

  test.each(["2028-02-29", "0004-02-29"])("29 February in a leap year: %s", (date) => {
    // 0004 guards against reading years 0-99 as 1900-1999: that bug would refuse this real date.
    const file = sample();
    expect(read({ ...file, days: [{ ...file.days[0], date }] }).ok).toBe(true);
  });
});

describe("readDataFile refuses a damaged or tampered file", () => {
  test("settings without the Split card's approval, as a file from before it was recorded", () => {
    const { splitCard: _, ...settings } = sample().settings;
    expect(read({ ...sample(), settings }).ok).toBe(false);
  });

  test("settings without the retired numbers, which would read as none retired", () => {
    const { retiredNumbers: _, ...settings } = sample().settings;
    expect(read({ ...sample(), settings }).ok).toBe(false);
  });

  test.each([
    ["text that isn't JSON", "{ not json"],
    ["an empty file", ""],
  ])("%s", (_, text) => {
    expect(issuesOf(readDataFile(text))).toEqual([{ path: "", message: "is not valid JSON" }]);
  });

  test.each([
    ["null", "null"],
    ["a list", "[]"],
    ["a number", "42"],
  ])("JSON that isn't an object: %s", (_, text) => {
    expect(issuesOf(readDataFile(text))).toEqual([
      { path: "/schemaVersion", message: "is missing or not a version such as 0.13.0" },
    ]);
  });

  test("deep nesting, as a problem rather than a crash", () => {
    const deep = `{"schemaVersion":"0.13.0","days":${"[".repeat(100_000)}${"]".repeat(100_000)}}`;
    expect(issuesOf(readDataFile(deep)).length).toBeGreaterThan(0);
  });

  test("a file over the size limit, counted in bytes, before parsing it", () => {
    expect(issuesOf(readDataFile(" ".repeat(MAX_DATA_FILE_BYTES + 1)))).toEqual([
      { path: "", message: `is larger than ${MAX_DATA_FILE_BYTES} bytes` },
    ]);
    const multiByte = `"${"é".repeat(MAX_DATA_FILE_BYTES / 2)}"`;
    expect(multiByte.length).toBeLessThan(MAX_DATA_FILE_BYTES);
    expect(issuesOf(readDataFile(multiByte))[0]?.message).toStartWith("is larger than");
  });

  test("a file exactly at the size limit is read", () => {
    const text = JSON.stringify(sample());
    const padded = text + " ".repeat(MAX_DATA_FILE_BYTES - new TextEncoder().encode(text).length);
    expect(readDataFile(padded).ok).toBe(true);
  });

  test.each([
    ["missing", undefined, "is missing or not a version such as 0.13.0", "invalid"],
    ["newer", "0.14.0", "is newer than this version of Tallied reads (0.13.0)", "newer"],
    ["older", "0.0.9", "is older than this version of Tallied reads (0.13.0)", "older"],
  ])("a schemaVersion that's %s, with how it compares", (_, schemaVersion, message, version) => {
    const result = read({ ...sample(), schemaVersion });
    expect(issuesOf(result)).toEqual([{ path: "/schemaVersion", message }]);
    expect(result).toMatchObject({ ok: false, version });
  });

  test("JSON that isn't an object has an invalid version; a current file that fails the schema has none", () => {
    expect(readDataFile("[1, 2]")).toMatchObject({ ok: false, version: "invalid" });
    expect("version" in read({ ...sample(), secretclient: 1 })).toBe(false);
  });

  test("a field the schema doesn't know, reported without its name", () => {
    expect(issuesOf(read({ ...sample(), secretclient: 1 }))).toEqual([
      { path: "", message: "must not have additional properties" },
    ]);
  });

  test("a row field the schema doesn't know, reported without its name", () => {
    const file = sample();
    expect(issuesOf(read({ ...file, days: [{ ...file.days[0], secretclient: 1 }] }))).toEqual([
      { path: "/days/0", message: "must not have additional properties" },
    ]);
  });

  test.each([
    ["a negative count", { commits: -1 }],
    ["a fractional count", { commits: 1.5 }],
    ["a count as text", { commits: "3" }],
    ["a count over the limit", { commits: 1_000_000_001 }],
    ["a month out of range", { date: "2026-13-01" }],
  ])("%s", (_, change) => {
    const file = sample();
    expect(paths({ ...file, days: [{ ...file.days[0], ...change }] }).some((p) => p.startsWith("/days/0"))).toBe(true);
  });

  test.each([
    ["a control character", "Type\u0000Script"],
    ["a direction-override mark", "TypeScript\u202e"],
    ["a C1 control character", "Type\u0085Script"],
    ["a paragraph separator", "Type\u2029Script"],
    ["a tag character", "TypeScript\u{E0041}"],
    ["only spaces", "   "],
  ])("a language name with %s", (_, name) => {
    const file = sample();
    const days = [{ ...file.days[0], languages: [{ name, added: 1, removed: 0 }] }];
    expect(paths({ ...file, days })).toContain("/days/0/languages/0/name");
  });

  test("an anonymous repo whose name isn't the anonymous label", () => {
    const file = sample();
    const repos = [{ key: "r2", kind: "anonymous", name: "octo-cat/secret-project" }];
    expect(paths({ ...file, repos, repoDays: [] }).some((p) => p.startsWith("/repos/0"))).toBe(true);
  });

  test("an org node ID in the approved settings", () => {
    const file = sample();
    expect(paths({ ...file, settings: { ...file.settings, namedRepos: ["O_kgDOAbCdEf"] } })).toContain(
      "/settings/namedRepos/0",
    );
  });
});

describe("readDataFile refuses dates and zones that don't exist", () => {
  test.each([
    ["days", "2026-02-31"],
    ["days", "2027-02-29"],
    ["repoDays", "2026-04-31"],
  ])("a %s row dated %s", (table, date) => {
    const file = sample();
    const rows =
      table === "days" ? { days: [{ ...file.days[0], date }] } : { repoDays: [{ ...file.repoDays[0], date }] };
    expect(issuesOf(read({ ...file, ...rows }))).toEqual([{ path: `/${table}/0/date`, message: "is not a real date" }]);
  });

  test("a generatedAt on a day that doesn't exist", () => {
    expect(issuesOf(read({ ...sample(), generatedAt: "2026-02-30T00:00:00Z" }))).toEqual([
      { path: "/generatedAt", message: "is not a real date" },
    ]);
  });

  test("a time zone that matches the pattern but doesn't exist", () => {
    expect(issuesOf(read({ ...sample(), timezone: "Mars/Olympus_Mons" }))).toEqual([
      { path: "/timezone", message: "is not a time zone this runtime knows" },
    ]);
  });
});

describe("readDataFile accepts what the publisher writes", () => {
  test.each<[string, number, number[]]>([
    ["a 29-minute session, the top of the under-30 bin", 29, [1, 0, 0, 0]],
    ["a 120-minute session, the top of the 60-120 bin", 120, [0, 0, 1, 0]],
    ["a 121-minute session, the bottom of the over-two-hours bin", 121, [0, 0, 0, 1]],
  ])("session minutes at the edge of their bin: %s", (_, sessionMinutes, sessionLengths) => {
    const file = sample();
    const [first, ...rest] = file.days;
    const row = { ...(first as DataFile["days"][number]), sessions: 1, sessionMinutes, sessionLengths };
    expect(read({ ...file, days: [row, ...rest] }).ok).toBe(true);
  });

  test("test lines exactly equal to a row's lines", () => {
    const file = sample();
    const [first, ...rest] = file.days;
    expect(read({ ...file, days: [{ ...(first as DataFile["days"][number]), testLines: 135 }, ...rest] }).ok).toBe(
      true,
    );
  });

  test("a repo row with no lines fields or commit sizes, as a counts-only anonymous row has", () => {
    const file = sample();
    const row = {
      date: "2026-11-30",
      repo: "r2",
      commits: 1,
      prsOpened: 0,
      prsMerged: 0,
      reviews: 0,
      issuesOpened: 0,
      commitHours: { "0": 1 },
      commitTypes: { none: 1 },
      subjectLengths: [0, 0, 0, 0, 0],
      sessions: 1,
      sessionMinutes: 0,
      sessionLengths: [1, 0, 0, 0],
    };
    expect(read({ ...file, repoDays: [...file.repoDays, row] }).ok).toBe(true);
  });

  test.each<[string, (row: DataFile["days"][number]) => DataFile["days"][number], string, string]>([
    [
      "hours that don't add up to the commits",
      (row) => ({ ...row, commitHours: {} }),
      "/days/0/commitHours",
      "doesn't add up to the row's commits",
    ],
    [
      "types that don't add up to the commits",
      (row) => ({ ...row, commitTypes: { feat: 1 } }),
      "/days/0/commitTypes",
      "doesn't add up to the row's commits",
    ],
    [
      "more sized commits than commits",
      (row) => ({ ...row, commitSizes: [4, 0, 0, 0, 0, 0] }),
      "/days/0/commitSizes",
      "adds up to more than the row's commits",
    ],
    [
      "more subject lengths than commits",
      (row) => ({ ...row, subjectLengths: [4, 0, 0, 0, 0] }),
      "/days/0/subjectLengths",
      "adds up to more than the row's commits",
    ],
    [
      // 3 commits, 1 typed none, so at most 1 merge: at least 2 must have a subject length.
      "more commits without a subject length than untyped commits",
      (row) => ({ ...row, subjectLengths: [1, 0, 0, 0, 0] }),
      "/days/0/subjectLengths",
      "leaves more commits without a subject length than commits typed none",
    ],
    [
      "session lengths that add up to more than the sessions",
      (row) => ({ ...row, sessionLengths: [1, 1, 0, 0] }),
      "/days/0/sessionLengths",
      "doesn't add up to the row's sessions",
    ],
    [
      "session lengths that add up to fewer than the sessions",
      (row) => ({ ...row, sessionLengths: [0, 0, 0, 0] }),
      "/days/0/sessionLengths",
      "doesn't add up to the row's sessions",
    ],
    [
      "a session over two hours with fewer minutes than that",
      (row) => ({ ...row, sessionLengths: [0, 0, 0, 1], sessionMinutes: 45 }),
      "/days/0/sessionMinutes",
      "doesn't fit the row's session lengths",
    ],
    [
      "a session under 30 minutes with more minutes than that",
      (row) => ({ ...row, sessionLengths: [1, 0, 0, 0], sessionMinutes: 45 }),
      "/days/0/sessionMinutes",
      "doesn't fit the row's session lengths",
    ],
    [
      "more test lines than lines",
      (row) => ({ ...row, testLines: 136 }),
      "/days/0/testLines",
      "is more than the row's lines",
    ],
    [
      "merge times that don't add up to the merged PRs",
      (row) => ({ ...row, prMergeHours: { "0": 2 } }),
      "/days/0/prMergeHours",
      "doesn't add up to the row's merged PRs",
    ],
    [
      "a merged PR with no merge time at all",
      (row) => {
        const { prMergeHours: _, ...rest } = row;
        return rest;
      },
      "/days/0/prMergeHours",
      "doesn't add up to the row's merged PRs",
    ],
    [
      "review outcomes that don't add up to the reviews",
      (row) => ({ ...row, reviewOutcomes: { approved: 1 } }),
      "/days/0/reviewOutcomes",
      "doesn't add up to the row's reviews",
    ],
    [
      "more timed reviews than reviews",
      (row) => ({ ...row, reviewResponseHours: { "0": 1 } }),
      "/days/0/reviewResponseHours",
      "adds up to more than the row's reviews",
    ],
    [
      "more sized PRs than PRs opened",
      (row) => ({ ...row, prSizes: [2, 0, 0, 0, 0, 0] }),
      "/days/0/prSizes",
      "adds up to more than the row's PRs opened",
    ],
    [
      "more sessions than commits",
      (row) => ({ ...row, sessions: 4 }),
      "/days/0/sessions",
      "is more than the row's commits",
    ],
    [
      "session minutes with no sessions",
      (row) => ({ ...row, sessions: 0, sessionMinutes: 5 }),
      "/days/0/sessionMinutes",
      "is above zero with no sessions",
    ],
  ])("commit style that disagrees with the row: %s", (_, change, path, message) => {
    const file = sample();
    const [first, ...rest] = file.days;
    expect(issuesOf(read({ ...file, days: [change(first as DataFile["days"][number]), ...rest] }))).toContainEqual({
      path,
      message,
    });
  });

  test("the same checks on a repo row, and an hour outside 0 to 23", () => {
    const file = sample();
    const repoDays = [{ ...file.repoDays[0], commitTypes: {} } as DataFile["repoDays"][number]];
    expect(issuesOf(read({ ...file, repoDays }))).toContainEqual({
      path: "/repoDays/0/commitTypes",
      message: "doesn't add up to the row's commits",
    });
    const sized = [{ ...file.repoDays[0], commitSizes: [2, 2, 0, 0, 0, 0] } as DataFile["repoDays"][number]];
    expect(issuesOf(read({ ...file, repoDays: sized }))).toContainEqual({
      path: "/repoDays/0/commitSizes",
      message: "adds up to more than the row's commits",
    });
    const tested = [{ ...file.repoDays[0], testLines: 136 } as DataFile["repoDays"][number]];
    expect(issuesOf(read({ ...file, repoDays: tested }))).toContainEqual({
      path: "/repoDays/0/testLines",
      message: "is more than the row's lines",
    });
    // Time bins run "0" to "6"; each record is checked by the schema, so the row's counts are left in step.
    for (const field of ["prFirstReviewHours", "reviewResponseHours"] as const) {
      for (const bin of ["7", "10", "-1"]) {
        const days = [{ ...file.days[0], reviews: 1, reviewOutcomes: { approved: 1 }, [field]: { [bin]: 1 } }];
        expect(issuesOf(read({ ...file, days } as DataFile)).map((issue) => issue.path)).toContain(`/days/0/${field}`);
      }
    }
    for (const bin of ["7", "10", "-1"]) {
      const days = [{ ...file.days[0], prMergeHours: { [bin]: 1 } } as DataFile["days"][number]];
      expect(issuesOf(read({ ...file, days })).map((issue) => issue.path)).toContain("/days/0/prMergeHours");
    }
    // An outcome GitHub doesn't have, on a row whose one review it accounts for: only the schema can refuse it.
    const outcomes = [{ ...file.days[0], reviews: 1, reviewOutcomes: { merged: 1 } }];
    expect(
      issuesOf(read({ ...file, days: outcomes } as unknown as DataFile)).some((issue) =>
        issue.path.startsWith("/days/0/reviewOutcomes"),
      ),
    ).toBe(true);
    // PR sizes are one entry per size bin, like commit sizes.
    const sizes = [{ ...file.days[0], prsOpened: 1, prSizes: [1] }];
    expect(issuesOf(read({ ...file, days: sizes } as unknown as DataFile)).map((issue) => issue.path)).toContain(
      "/days/0/prSizes",
    );
    for (const hour of ["24", "09", "-1", "9.5"]) {
      const days = [{ ...file.days[0], commitHours: { [hour]: 3 } } as DataFile["days"][number]];
      expect(issuesOf(read({ ...file, days })).map((issue) => issue.path)).toContain("/days/0/commitHours");
    }
    const typo = [{ ...file.days[0], commitTypes: { feature: 3 } } as unknown as DataFile["days"][number]];
    expect(read({ ...file, days: typo }).ok).toBe(false);
  });

  test("Other as a language", () => {
    const file = sample();
    const days = [{ ...file.days[0], languages: [{ name: "Other", added: 1, removed: 0 }] }];
    expect(read({ ...file, days }).ok).toBe(true);
  });
});

describe("readDataFile refuses an approved source that isn't a neutral secret name", () => {
  const S1 = { label: "s1", kind: "github", secret: "TALLIED_SOURCE_1" };
  test.each([
    ["a secret that isn't TALLIED_SOURCE_N", { ...S1, secret: "GITHUB_TOKEN" }],
    ["a field the schema doesn't know", { ...S1, owner: "acme" }],
    ["a kind that isn't github", { ...S1, kind: "gitlab" }],
  ])("%s", (_name, source) => {
    const file = sample();
    expect(read({ ...file, settings: { ...file.settings, sources: [source] } }).ok).toBe(false);
  });
});

describe("readDataFile holds the approved settings to the config's rules", () => {
  test.each([
    [
      "sources",
      {
        sources: [
          { label: "s1", kind: "github", secret: "TALLIED_SOURCE_1" },
          { ...{ label: "s1", kind: "github", secret: "TALLIED_SOURCE_1" }, secret: "TALLIED_SOURCE_2" },
        ],
      },
      "/settings/sources/1/label",
    ],
    [
      "anonymousRows",
      {
        anonymousRows: [
          { id: REPO_ID, number: 1, show: "everything" },
          { id: REPO_ID, number: 2, show: "counts" },
        ],
      },
      "/settings/anonymousRows/1/id",
    ],
    [
      "anonymousRows' numbers",
      {
        anonymousRows: [
          { id: REPO_ID, number: 1, show: "everything" },
          { id: "R_kgDOGhIjKl", number: 1, show: "counts" },
        ],
      },
      "/settings/anonymousRows/1/number",
    ],
    ["retiredNumbers", { retiredNumbers: [2, 2] }, "/settings/retiredNumbers/1"],
    ["namedRepos", { namedRepos: [REPO_ID, REPO_ID] }, "/settings/namedRepos/1"],
    ["namedOwners, in different case", { namedOwners: ["Octo-Cat", "octo-cat"] }, "/settings/namedOwners/1"],
    [
      "groups",
      {
        groups: [{ label: "Personal" }, { label: "Personal" }],
      },
      "/settings/groups/1",
    ],
    [
      "privateGroups",
      {
        privateGroups: [
          { label: "Personal", fingerprint: "0123456789abcdef" },
          { label: "Personal", fingerprint: "fedcba9876543210" },
        ],
      },
      "/settings/privateGroups/1",
    ],
  ])("the same entry twice in %s", (_, change, path) => {
    const file = sample();
    expect(paths({ ...file, settings: { ...file.settings, ...change } })).toContain(path);
  });

  test.each([
    ["a fingerprint of the wrong length", "0123456789abcde"],
    ["one in upper case", "0123456789ABCDEF"],
    ["a repo's node ID in its place", REPO_ID],
  ])("a private group with %s", (_, fingerprint) => {
    const file = sample();
    const settings = { ...file.settings, privateGroups: [{ label: "Personal", fingerprint }] };
    expect(read({ ...file, settings }).ok).toBe(false);
  });

  test("a private group no group in the settings has", () => {
    const file = sample();
    const settings = { ...file.settings, privateGroups: [{ label: "Client", fingerprint: "0123456789abcdef" }] };
    expect(issuesOf(read({ ...file, settings }))).toEqual([
      { path: "/settings/privateGroups/0/label", message: "names no group in settings.groups" },
    ]);
  });

  test("held groups: a label listed twice, one no group has, and one the settings record as published", () => {
    const file = sample();
    const settings = { ...file.settings, groups: [{ label: "Personal" }, { label: "Side" }] };
    expect(read({ ...file, settings, heldGroups: ["Side"] }).ok).toBe(true);
    expect(issuesOf(read({ ...file, settings, heldGroups: ["Side", "Side"] }))).toEqual([
      { path: "/heldGroups/1", message: "repeats another held group's label" },
    ]);
    expect(issuesOf(read({ ...file, settings, heldGroups: ["Client"] }))).toEqual([
      { path: "/heldGroups/0", message: "names no group in settings.groups" },
    ]);
    expect(issuesOf(read({ ...file, settings, heldGroups: ["Personal"] }))).toEqual([
      { path: "/heldGroups/0", message: "names a group settings.privateGroups records as published" },
    ]);
    expect(paths({ ...file, settings, heldGroups: [] })).toEqual(["/heldGroups"]);
  });

  test("a private-repo count while showCount is off", () => {
    expect(issuesOf(read({ ...sample(), privateRepos: 2 }))).toEqual([
      { path: "/privateRepos", message: "is present although settings.showCount is false" },
    ]);
  });

  test("a private-repo count is accepted when showCount is on", () => {
    const file = sample();
    expect(read({ ...file, settings: { ...file.settings, showCount: true }, privateRepos: 2 }).ok).toBe(true);
  });

  test("a row on a retired number", () => {
    const file = sample();
    expect(issuesOf(read({ ...file, settings: { ...file.settings, retiredNumbers: [1] } }))).toEqual([
      {
        path: "/settings/anonymousRows/0/number",
        message: "is a retired number; a removed row's number is never used again",
      },
    ]);
  });

  test("a repo that is both named and anonymous", () => {
    const file = sample();
    expect(issuesOf(read({ ...file, settings: { ...file.settings, namedRepos: [REPO_ID] } }))).toEqual([
      { path: "/settings/anonymousRows/0/id", message: "is also a named repo; a repo is either named or anonymous" },
    ]);
  });
});

describe("readDataFile refuses rows that don't fit together", () => {
  test("two rows for the same day and group", () => {
    const file = sample();
    expect(paths({ ...file, days: [...file.days, file.days[1]] })).toContain("/days/2");
  });

  test("two rows for the same day and repo", () => {
    const file = sample();
    expect(paths({ ...file, repoDays: [...file.repoDays, file.repoDays[0]] })).toContain("/repoDays/1");
  });

  test("a row for a group the settings don't list", () => {
    const file = sample();
    expect(paths({ ...file, days: [{ ...file.days[1], group: "Studio" }] })).toContain("/days/0/group");
  });

  test.each(["Private project 0", "Private project 01", "Private project 1000"])("an anonymous label %p", (name) => {
    const file = sample();
    const repos = [...file.repos.slice(0, 1), { key: "r2", kind: "anonymous" as const, name }];
    expect(paths({ ...file, repos })).toContain("/repos/1/name");
  });

  test("an anonymous row whose number the settings don't list", () => {
    const file = sample();
    const repos = [...file.repos.slice(0, 1), { key: "r2", kind: "anonymous" as const, name: "Private project 2" }];
    expect(paths({ ...file, repos })).toContain("/repos/1/name");
  });

  test.each([
    ["a month table", (f: DataFile) => ({ ...f, months: [] }), ""],
    [
      "a privateDetail setting",
      (f: DataFile) => ({ ...f, settings: { ...f.settings, privateDetail: "counts" } }),
      "/settings",
    ],
    [
      "a group's privateDetail setting",
      (f: DataFile) => ({
        ...f,
        settings: { ...f.settings, groups: [{ label: "Personal", privateDetail: "counts" }] },
      }),
      "/settings/groups/0",
    ],
  ])("%s, which the data file no longer has", (_, change, path) => {
    expect(issuesOf(read(change(sample())))).toContainEqual({ path, message: "must not have additional properties" });
  });

  test("a language off GitHub Linguist's list, or one repeated, in a shown repo's own row", () => {
    const file = sample();
    const repoDays = [
      {
        ...file.repoDays[0],
        languages: [
          { name: "AcmeScript", added: 1, removed: 0 },
          { name: "Go", added: 1, removed: 0 },
          { name: "Go", added: 2, removed: 0 },
        ],
      },
    ];
    const issues = issuesOf(read({ ...file, repoDays } as DataFile));
    expect(issues).toContainEqual({
      path: "/repoDays/0/languages/0/name",
      message: "is not on GitHub Linguist's list",
    });
    expect(issues).toContainEqual({ path: "/repoDays/0/languages/2", message: "repeats another language in this row" });
  });

  test("a language off GitHub Linguist's list", () => {
    const file = sample();
    const days = [{ ...file.days[0], languages: [{ name: "AcmeScript", added: 1, removed: 0 }] }];
    expect(issuesOf(read({ ...file, days }))).toContainEqual({
      path: "/days/0/languages/0/name",
      message: "is not on GitHub Linguist's list",
    });
  });

  test("a repo row whose key isn't in repos", () => {
    const file = sample();
    expect(paths({ ...file, repoDays: [{ ...file.repoDays[0], repo: "r9" }] })).toContain("/repoDays/0/repo");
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
    expect(paths({ ...file, days: [{ ...file.days[0], languages: [lang, lang] }] })).toContain("/days/0/languages/1");
  });
});

describe("readDataFile messages never contain a value read from the file", () => {
  test.each([
    [
      "an unknown group",
      (f: DataFile) => ({ ...f, days: [{ ...f.days[1], group: "secret-client" }] }),
      "secret-client",
    ],
    ["an unknown repo key", (f: DataFile) => ({ ...f, repoDays: [{ ...f.repoDays[0], repo: "r77" }] }), "r77"],
    [
      "a bad anonymous name",
      (f: DataFile) => ({ ...f, repos: [{ key: "r2", kind: "anonymous", name: "secret-project" }], repoDays: [] }),
      "secret-project",
    ],
    ["a newer version", (f: DataFile) => ({ ...f, schemaVersion: "0.42.0" }), "0.42"],
    ["an unknown time zone", (f: DataFile) => ({ ...f, timezone: "Secret/Place" }), "Secret"],
  ])("%s", (_, change, value) => {
    const issues = issuesOf(read(change(sample())));
    expect(issues.length).toBeGreaterThan(0);
    for (const issue of issues) expect(issue.message).not.toContain(value);
  });
});
