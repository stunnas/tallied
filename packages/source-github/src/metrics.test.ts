// The v1 metrics proven end to end on the standard fixture repos: each is built and read with git as a run reads a
// repo, counted, published by core and measured, and every number is the one the scenarios make obvious.
import { afterAll, describe, expect, test } from "bun:test";
import {
  type Collected,
  type CollectedDay,
  counts,
  languagesOverTime,
  linesAndLanguages,
  publish,
  resolveConfig,
  SCHEMA_VERSION,
} from "@tallied/core";
import { type BuiltRepo, buildRepo, ME, SCENARIOS, type ScenarioName } from "@tallied/fixtures";
import { countCommits, usersCommit } from "./git/count.ts";
import { readRepo } from "./git/read-repo.ts";

const IDENTITY = { emails: [...ME.emails], login: ME.login };
const built: BuiltRepo[] = [];
afterAll(async () => {
  for (const repo of built) await repo.remove();
});

/** One scenario as a collected repo's days, read and counted the way a run does. */
async function daysOf(name: ScenarioName, repo: string): Promise<CollectedDay[]> {
  const fixture = await buildRepo(SCENARIOS[name].spec);
  built.push(fixture);
  fixture.git("config", "uploadpack.allowFilter", "true");
  const commits = await readRepo({ remote: `file://${fixture.dir}`, allowLocal: true, select: usersCommit(IDENTITY) });
  return countCommits(commits, IDENTITY, { timezone: "UTC", coAuthoredLines: "none", exclude: [] }).map((day) => ({
    ...day,
    repo,
    prsOpened: 0,
    prsMerged: 0,
    reviews: 0,
    issuesOpened: 0,
  }));
}

async function published() {
  const days = [
    ...(await daysOf("authorship", "R_kgDOauthorship")),
    ...(await daysOf("noise", "R_kgDOnoise")),
    ...(await daysOf("imports", "R_kgDOimports")),
  ];
  const collected: Collected = {
    generatedAt: "2026-12-03T12:00:00Z",
    timezone: "UTC",
    repos: [
      { id: "R_kgDOauthorship", name: "octo-cat/authorship", private: false, groups: ["All"] },
      { id: "R_kgDOnoise", name: "octo-cat/noise", private: true, groups: ["All"] },
      { id: "R_kgDOimports", name: "octo-cat/imports", private: false, groups: ["All"] },
    ],
    days,
  };
  const config = resolveConfig({
    schemaVersion: SCHEMA_VERSION,
    sources: [{ label: "s1", kind: "github", secret: "TALLIED_SOURCE_1" }],
  } as never);
  return { file: publish(collected, config), days };
}

describe("the v1 core metrics on the fixture repos", () => {
  test("count every commit, the private repo's included, on the days they were made", async () => {
    const { file, days } = await published();
    const result = counts(file);
    // authorship has 5 of the user's commits and imports 3; noise's count comes from its own days.
    const noise = days.filter((day) => day.repo === "R_kgDOnoise").reduce((sum, day) => sum + day.commits, 0);
    expect(result.commits).toBe(5 + 3 + noise);
    expect(result.activeDays).toBe(new Set(days.map((day) => day.date)).size);
  });

  test("give lines and languages by the counting rules: no lockfiles or vendored code, imports apart", async () => {
    const { file } = await published();
    expect(linesAndLanguages(file)).toEqual({
      lines: { added: 60 + 21 + 5000, removed: 0, importedAdded: 5001, importedRemoved: 5001 },
      languages: [
        { name: "TypeScript", added: 60 + 12 + 5000, removed: 0, share: 5072 / 5081 },
        { name: "Other", added: 9, removed: 0, share: 9 / 5081 },
      ],
    });
    // Markdown's 9 lines are under the default 1% share, so they go to Other; with no minimum they're named.
    expect(linesAndLanguages(file, {}, { minShare: 0 }).languages?.map((l) => l.name)).toEqual([
      "TypeScript",
      "Markdown",
    ]);
  });

  test("show a public repo's own languages, and nothing of the private one's", async () => {
    const { file } = await published();
    const key = (name: string) => file.repos.find((repo) => repo.name === name)?.key as string;
    expect(linesAndLanguages(file, { repo: key("octo-cat/imports") }).languages?.map((l) => l.name)).toEqual([
      "TypeScript",
    ]);
    expect(file.repos.map((repo) => repo.name)).not.toContain("octo-cat/noise");
    expect(JSON.stringify(file)).not.toContain("noise");
  });

  test("give languages over time with every month between the first and the last", async () => {
    const { file } = await published();
    const series = languagesOverTime(file, {}, { minShare: 0 });
    expect(series.languages).toEqual(["TypeScript", "Markdown"]);
    const months = series.months.map((m) => m.month);
    expect(months).toEqual([...months].sort());
    const total = series.months.reduce((sum, m) => sum + (m.lines.TypeScript ?? 0) + (m.lines.Markdown ?? 0), 0);
    expect(total).toBe(5081);
  });
});
