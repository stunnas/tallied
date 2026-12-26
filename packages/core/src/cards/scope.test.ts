import { describe, expect, test } from "bun:test";
import { addDays } from "../dates/day.ts";
import type { DataFile } from "../schema/data-file.ts";
import { SCHEMA_VERSION } from "../schema/version.ts";
import { activityFigures } from "./activity.ts";
import { commitStyleFigures } from "./commit-style.ts";
import { languagesFigures } from "./languages.ts";
import { profileFigures } from "./profile.ts";
import { projectsFigures } from "./projects.ts";
import { pullRequestsFigures } from "./pull-requests.ts";
import { rhythmFigures } from "./rhythm.ts";
import { resolveCardScope, scopeLabel } from "./scope.ts";

// The year ends on Friday 4 December 2026, the day the file was made.
const TODAY = "2026-12-04";
const RECENT = "2026-11-02";
const EARLY = "2026-01-05";

type Day = DataFile["days"][number];
type RepoDay = DataFile["repoDays"][number];

const QUIET = {
  prsOpened: 0,
  prsMerged: 0,
  reviews: 0,
  issuesOpened: 0,
  commitHours: {},
  commitTypes: {},
  subjectLengths: [0, 0, 0, 0, 0],
  sessions: 0,
  sessionMinutes: 0,
  sessionLengths: [0, 0, 0, 0],
};
const LINES = { linesAdded: 0, linesRemoved: 0, importedAdded: 0, importedRemoved: 0 };

/** `n` non-merge feat commits at 10:00 with `lines` lines of TypeScript, `tests` of them in tests, and `prs` merged. */
const work = (n: number, lines: number, prs = 0, tests = 0, released = 0) => ({
  commits: n,
  commitHours: { "10": n },
  commitTypes: { feat: n },
  subjectLengths: [0, n, 0, 0, 0],
  commitSizes: [0, n, 0, 0, 0, 0],
  linesAdded: lines,
  prsOpened: prs,
  prsMerged: prs,
  testLines: tests,
  releases: released,
  languages: [{ name: "TypeScript", added: lines, removed: 0 }],
});

function day(date: string, group: string | null, extra: Partial<Day> = {}): Day {
  return { date, group, ...QUIET, ...LINES, commits: 0, commitSizes: [0, 0, 0, 0, 0, 0], languages: [], ...extra };
}

function repoDay(date: string, repo: string, extra: Partial<RepoDay> = {}): RepoDay {
  return { date, repo, ...QUIET, ...LINES, commits: 0, commitSizes: [0, 0, 0, 0, 0, 0], languages: [], ...extra };
}

// All groups: active on RECENT, the day after, and the last two days, so its current streak is 2; Work's 6 commits on
// RECENT and the day after, a run of 2; Home's 4 on RECENT alone. Repo r1 (public) has 3 recent commits, 2 releases and
// 10 test lines of 30; r2 (named private) 1 early commit; r3 is an anonymous private row; r4 (public) had none in the
// year.
const FILE: DataFile = {
  schemaVersion: SCHEMA_VERSION,
  generatedAt: `${TODAY}T12:00:00Z`,
  timezone: "UTC",
  timezoneSet: false,
  settings: {
    sources: [],
    groups: [{ label: "Work" }, { label: "Home" }],
    anonymousRows: [],
    privateGroups: [],
    retiredNumbers: [],
    namedRepos: [],
    namedOwners: [],
    showCount: true,
    firstReviewTimes: false,
    splitCard: false,
    contributionsElsewhere: false,
  },
  repos: [
    { key: "r1", kind: "public", name: "Octo/Hello", stars: 7, created: "2020-01-01" },
    { key: "r2", kind: "named", name: "octo/secret", stars: 2, created: "2020-01-01" },
    { key: "r3", kind: "anonymous", name: "Private project 1" },
    { key: "r4", kind: "public", name: "octo/still", stars: 1, created: "2020-01-01" },
  ],
  days: [
    day(RECENT, null, work(8, 80, 4, 20, 5)),
    day(addDays(RECENT, 1), null, work(2, 20)),
    day(addDays(TODAY, -1), null, work(1, 10)),
    day(TODAY, null, work(1, 10)),
    day(RECENT, "Work", work(4, 40, 3)),
    day(addDays(RECENT, 1), "Work", work(2, 20)),
    day(RECENT, "Home", work(4, 40, 1)),
  ],
  repoDays: [
    repoDay(RECENT, "r1", work(3, 30, 2, 10, 2)),
    repoDay(EARLY, "r2", work(1, 10)),
    repoDay(RECENT, "r3", work(2, 20)),
    repoDay(addDays(EARLY, -60), "r4", work(1, 10)),
  ],
  privateRepos: 2,
  followers: 5,
};

const ID = "R_kgDOAbCdEf";
const keys: Record<string, string> = { [ID]: "r2", R_kgDOGhIjKl: "r3", R_kgDOpublic: "r1", R_kgDOgone: "r9" };
const keyOfId = (id: string) => keys[id];

describe("resolveCardScope", () => {
  test("a group in the data file, by its label", () => {
    expect(resolveCardScope(FILE, { card: "rhythm", group: "Work" })).toEqual({ ok: true, scope: { group: "Work" } });
    expect(resolveCardScope(FILE, { card: "rhythm", group: "Studio" })).toEqual({
      ok: false,
      message: "names no group in the data file",
    });
  });

  test("a public repo by owner/name, without regard to case; a named private repo never by name", () => {
    expect(resolveCardScope(FILE, { card: "rhythm", repo: "octo/hello" })).toEqual({ ok: true, scope: { repo: "r1" } });
    // Named, but tallied.yml names a private repo only by its node ID.
    expect(resolveCardScope(FILE, { card: "rhythm", repo: "octo/secret" }).ok).toBe(false);
    expect(resolveCardScope(FILE, { card: "rhythm", repo: "octo/missing" })).toEqual({
      ok: false,
      message: "names no public repo in the data file",
    });
  });

  test("a repo by node ID needs the run's lookup, and must be public or named, never an anonymous row", () => {
    expect(resolveCardScope(FILE, { card: "rhythm", repo: ID }, keyOfId)).toEqual({ ok: true, scope: { repo: "r2" } });
    expect(resolveCardScope(FILE, { card: "rhythm", repo: "R_kgDOpublic" }, keyOfId)).toEqual({
      ok: true,
      scope: { repo: "r1" },
    });
    expect(resolveCardScope(FILE, { card: "rhythm", repo: ID })).toEqual({
      ok: false,
      message: "names no public or named repo in the data file",
    });
    expect(resolveCardScope(FILE, { card: "rhythm", repo: "R_kgDOGhIjKl" }, keyOfId).ok).toBe(false);
    // A lookup that gives a key the data file doesn't have.
    expect(resolveCardScope(FILE, { card: "rhythm", repo: "R_kgDOgone" }, keyOfId).ok).toBe(false);
  });

  test("scopeLabel names a group by its label and a repo by the data file's name, never an anonymous one", () => {
    expect(scopeLabel(FILE, { group: "Work" })).toEqual({ kind: "group", label: "Work" });
    expect(scopeLabel(FILE, { repo: "r1" })).toEqual({ kind: "repo", name: "Octo/Hello" });
    expect(scopeLabel(FILE)).toBeUndefined();
    expect(() => scopeLabel(FILE, { repo: "r3" })).toThrow("isn't public or named");
  });
});

describe("a scoped card's figures count only its group or repo", () => {
  const CONFIG = { languages: { top: 4, minShare: 0, hide: [] }, cards: { trophies: [], languageColorOverrides: {} } };

  test("the profile card: commits, PRs, the streak and languages scoped; no trophies or repo count", () => {
    const all = profileFigures(FILE, CONFIG, "octo");
    expect([all.commits, all.prsMerged, all.streak, all.scope, all.repos]).toEqual([
      12,
      4,
      2,
      undefined,
      { public: 2, private: 2 },
    ]);
    // It earns First Merge over all groups, so leaving trophies out of a scoped card is a real difference.
    expect(all.trophies.length).toBeGreaterThan(0);
    const work = profileFigures(FILE, CONFIG, "octo", { group: "Work" });
    expect([work.commits, work.prsMerged, work.streak, work.trophies, work.repos]).toEqual([6, 3, 0, [], undefined]);
    expect(work.scope).toEqual({ kind: "group", label: "Work" });
    const repo = profileFigures(FILE, CONFIG, "octo", { repo: "r1" });
    expect([repo.commits, repo.prsMerged, repo.streak, repo.languages.map((l) => l.name)]).toEqual([
      3,
      2,
      0,
      ["TypeScript"],
    ]);
  });

  test("Languages, Activity, Rhythm, Pull requests and Commit style, by group and by repo", () => {
    const work = { group: "Work" } as const;
    expect(languagesFigures(FILE, CONFIG).lines).toBe(120);
    expect(languagesFigures(FILE, CONFIG, work)).toMatchObject({ lines: 60, scope: { kind: "group", label: "Work" } });
    expect(languagesFigures(FILE, CONFIG, { repo: "r1" }).lines).toBe(30);
    const activity = (scope?: Parameters<typeof activityFigures>[1]) => {
      const f = activityFigures(FILE, scope);
      return [f.activeDays, f.streak, f.longest];
    };
    expect(activity()).toEqual([4, 2, 2]);
    expect(activity(work)).toEqual([2, 0, 2]);
    expect(activity({ group: "Home" })).toEqual([1, 0, 1]);
    expect(activity({ repo: "r2" })).toEqual([1, 0, 1]);
    expect(rhythmFigures(FILE, work).byHour[10]).toBe(6);
    expect(rhythmFigures(FILE, { repo: "r1" }).byHour[10]).toBe(3);
    const prs = pullRequestsFigures(FILE, { repo: "r1" });
    expect([prs.merged, prs.repos, prs.scope]).toEqual([2, undefined, { kind: "repo", name: "Octo/Hello" }]);
    expect(pullRequestsFigures(FILE, { group: "Home" }).merged).toBe(1);
    expect(pullRequestsFigures(FILE).repos).toEqual({ public: 2, private: 2 });
    expect(commitStyleFigures(FILE, { repo: "r1" }).commits).toBe(3);
    expect(commitStyleFigures(FILE, work).commits).toBe(6);
  });

  test("Projects for a repo: its state, stars, releases and test share, and nothing only the account has", () => {
    expect(projectsFigures(FILE, { repo: "r1" })).toEqual({
      scope: { kind: "repo", name: "Octo/Hello" },
      state: "active",
      stars: 7,
      releases: 2,
      testShare: 10 / 30,
      quietAfterDays: 180,
    });
    // r2's only activity was early in the year: quiet now. r4 had none in the year.
    expect(projectsFigures(FILE, { repo: "r2" })).toMatchObject({ state: "quiet", stars: 2, releases: 0 });
    expect(projectsFigures(FILE, { repo: "r4" })).toMatchObject({ state: "none", stars: 1 });
  });

  test("Projects for a group: only releases and test share, since repo entries say nothing of groups", () => {
    expect(projectsFigures(FILE, { group: "Home" })).toEqual({
      scope: { kind: "group", label: "Home" },
      releases: 0,
      testShare: 0,
      quietAfterDays: 180,
    });
    expect(projectsFigures(FILE)).toMatchObject({ followers: 5, releases: 5, testShare: 20 / 120 });
  });
});
