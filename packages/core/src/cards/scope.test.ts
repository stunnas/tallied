import { describe, expect, test } from "bun:test";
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

/** `n` non-merge feat commits at 10:00 with `lines` lines of TypeScript, and `prs` PRs merged. */
const work = (n: number, lines: number, prs = 0) => ({
  commits: n,
  commitHours: { "10": n },
  commitTypes: { feat: n },
  subjectLengths: [0, n, 0, 0, 0],
  commitSizes: [0, n, 0, 0, 0, 0],
  linesAdded: lines,
  prsOpened: prs,
  prsMerged: prs,
  languages: [{ name: "TypeScript", added: lines, removed: 0 }],
});

function day(date: string, group: string | null, extra: Partial<Day> = {}): Day {
  return { date, group, ...QUIET, ...LINES, commits: 0, commitSizes: [0, 0, 0, 0, 0, 0], languages: [], ...extra };
}

function repoDay(date: string, repo: string, extra: Partial<RepoDay> = {}): RepoDay {
  return { date, repo, ...QUIET, ...LINES, commits: 0, commitSizes: [0, 0, 0, 0, 0, 0], languages: [], ...extra };
}

// All groups: 10 commits; Work: 6 of them; Home: 4. Repo r1 (public) has 3 recent ones, r2 (named private) 1 early
// one, r3 is an anonymous private row with 2.
const FILE: DataFile = {
  schemaVersion: SCHEMA_VERSION,
  generatedAt: `${TODAY}T12:00:00Z`,
  timezone: "UTC",
  timezoneSet: false,
  settings: {
    sources: [],
    groups: [{ label: "Work" }, { label: "Home" }],
    anonymousRows: [],
    namedRepos: [],
    namedOwners: [],
    showCount: true,
    firstReviewTimes: false,
  },
  repos: [
    { key: "r1", kind: "public", name: "Octo/Hello", stars: 7, created: "2020-01-01" },
    { key: "r2", kind: "named", name: "octo/secret", stars: 2, created: "2020-01-01" },
    { key: "r3", kind: "anonymous", name: "Private project 1" },
  ],
  days: [day(RECENT, null, work(10, 100, 4)), day(RECENT, "Work", work(6, 60, 3)), day(RECENT, "Home", work(4, 40, 1))],
  repoDays: [
    repoDay(RECENT, "r1", work(3, 30, 2)),
    repoDay(EARLY, "r2", work(1, 10)),
    repoDay(RECENT, "r3", work(2, 20)),
  ],
  privateRepos: 2,
  followers: 5,
};

const ID = "R_kgDOAbCdEf";
const keys: Record<string, string> = { [ID]: "r2", R_kgDOGhIjKl: "r3" };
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
    expect(resolveCardScope(FILE, { card: "rhythm", repo: ID })).toEqual({
      ok: false,
      message: "names no public or named repo in the data file",
    });
    expect(resolveCardScope(FILE, { card: "rhythm", repo: "R_kgDOGhIjKl" }, keyOfId).ok).toBe(false);
  });

  test("scopeLabel names a group by its label and a repo by the data file's name, never an anonymous one", () => {
    expect(scopeLabel(FILE, { group: "Work" })).toEqual({ kind: "group", label: "Work" });
    expect(scopeLabel(FILE, { repo: "r1" })).toEqual({ kind: "repo", name: "Octo/Hello" });
    expect(scopeLabel(FILE)).toBeUndefined();
    expect(() => scopeLabel(FILE, { repo: "r3" })).toThrow("isn't public or named");
  });
});

describe("a scoped card's figures count only its group or repo", () => {
  const CONFIG = { languages: { top: 4, minShare: 0 }, cards: { trophies: [], languageColorOverrides: {} } };

  test("the profile card: commits, PRs and languages scoped; no trophies or repo count", () => {
    const all = profileFigures(FILE, CONFIG, "octo");
    expect([all.commits, all.prsMerged, all.scope, all.repos]).toEqual([10, 4, undefined, { public: 1, private: 2 }]);
    const work = profileFigures(FILE, CONFIG, "octo", { group: "Work" });
    expect([work.commits, work.prsMerged, work.trophies, work.repos]).toEqual([6, 3, [], undefined]);
    expect(work.scope).toEqual({ kind: "group", label: "Work" });
    const repo = profileFigures(FILE, CONFIG, "octo", { repo: "r1" });
    expect([repo.commits, repo.prsMerged, repo.streak, repo.languages.map((l) => l.name)]).toEqual([
      3,
      2,
      0,
      ["TypeScript"],
    ]);
  });

  test("Languages, Activity, Rhythm, Pull requests and Commit style", () => {
    const work = { group: "Work" } as const;
    expect(languagesFigures(FILE, CONFIG, work)).toMatchObject({ lines: 60, scope: { kind: "group", label: "Work" } });
    expect(activityFigures(FILE, { repo: "r2" }).activeDays).toBe(1);
    expect(rhythmFigures(FILE, work).byHour[10]).toBe(6);
    const prs = pullRequestsFigures(FILE, { repo: "r1" });
    expect([prs.merged, prs.repos, prs.scope]).toEqual([2, undefined, { kind: "repo", name: "Octo/Hello" }]);
    expect(pullRequestsFigures(FILE).repos).toEqual({ public: 1, private: 2 });
    expect(commitStyleFigures(FILE, { repo: "r1" }).commits).toBe(3);
  });

  test("Projects for a repo: its own activity, state and stars, no followers or list", () => {
    expect(projectsFigures(FILE, { repo: "r1" })).toMatchObject({
      reposActive: 1,
      active: 1,
      quiet: 0,
      stars: 7,
      followers: undefined,
      top: [],
      repos: undefined,
    });
    // r2's only activity was early in the year: quiet now.
    expect(projectsFigures(FILE, { repo: "r2" })).toMatchObject({ reposActive: 1, active: 0, quiet: 1, stars: 2 });
  });

  test("Projects for a group: repo figures undefined, since repo entries say nothing of groups", () => {
    expect(projectsFigures(FILE, { group: "Home" })).toMatchObject({
      reposActive: undefined,
      active: undefined,
      quiet: undefined,
      stars: undefined,
      followers: undefined,
      scope: { kind: "group", label: "Home" },
    });
    expect(projectsFigures(FILE).followers).toBe(5);
  });
});
