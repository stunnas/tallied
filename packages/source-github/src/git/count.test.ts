// The git half against the standard fixture repos: each scenario is built, cloned the way a run clones a repo, and
// counted, and every number is the one its spec makes obvious.
import { afterAll, describe, expect, test } from "bun:test";
import { readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { type BuiltRepo, buildRepo, ME, SCENARIOS, type ScenarioName } from "@tallied/fixtures";
import { type CountOptions, countCommits, dayIn, type GitDay, IMPORT_THRESHOLD } from "./count.ts";
import type { LogCommit } from "./log.ts";
import { readRepo } from "./read-repo.ts";

const IDENTITY = { emails: [...ME.emails], login: ME.login };
const OPTIONS: CountOptions = { timezone: "UTC", coAuthoredLines: "none", exclude: [] };

const built = new Map<ScenarioName, BuiltRepo>();
const histories = new Map<ScenarioName, LogCommit[]>();
async function history(name: ScenarioName): Promise<LogCommit[]> {
  const cached = histories.get(name);
  if (cached !== undefined) return cached;
  const repo = await buildRepo(SCENARIOS[name].spec);
  built.set(name, repo);
  const commits = await readRepo({ remote: repo.dir });
  histories.set(name, commits);
  return commits;
}
afterAll(async () => {
  for (const repo of built.values()) await repo.remove();
});

async function count(name: ScenarioName, options: Partial<CountOptions> = {}): Promise<GitDay[]> {
  return countCommits(await history(name), IDENTITY, { ...OPTIONS, ...options });
}

describe("authorship", () => {
  test("counts the user's commits by a listed email and by the noreply address, never someone else's", async () => {
    const [day] = await count("authorship");
    // a.ts, b.ts and c.ts are the user's alone; mona's d.ts isn't theirs; e.ts and f.ts are co-authored.
    expect(day?.commits).toBe(5);
  });

  test.each([
    ["none", 10 + 20 + 30],
    ["split", 10 + 20 + 30 + 50 / 2 + 60 / 2],
    ["full", 10 + 20 + 30 + 50 + 60],
  ] as const)("with coAuthoredLines %p, gives %p lines", async (coAuthoredLines, lines) => {
    const [day] = await count("authorship", { coAuthoredLines });
    expect(day?.linesAdded).toBe(lines);
    expect(day?.languages).toEqual([{ name: "TypeScript", added: lines, removed: 0 }]);
  });

  test("never returns an email, a name or a message", async () => {
    const text = JSON.stringify(await count("authorship", { coAuthoredLines: "full" }));
    expect(text).not.toContain("@");
    expect(text).not.toContain("Octo");
    expect(text).not.toContain("Mona");
    expect(text).not.toContain("paired");
  });
});

describe("time zones", () => {
  const days = (result: GitDay[]) => Object.fromEntries(result.map((day) => [day.date, day.commits]));

  test.each([
    ["UTC", { "2026-03-01": 1, "2026-03-02": 1, "2026-03-03": 1 }],
    ["Asia/Tokyo", { "2026-03-02": 2, "2026-03-03": 1 }],
    ["America/Los_Angeles", { "2026-03-01": 2, "2026-03-03": 1 }],
  ])("in %p, puts each commit on its author date's day", async (timezone, expected) => {
    expect(days(await count("timeZones", { timezone }))).toEqual(expected);
  });

  test("uses the author date, not a rebase's later committer date", async () => {
    const result = await count("timeZones");
    expect(result.map((day) => day.date)).not.toContain("2026-03-05");
  });
});

describe("noise", () => {
  test("counts src/ and docs/, and leaves out the lockfiles, vendor/ and dist/", async () => {
    const [day] = await count("noise");
    expect(day?.languages).toEqual([
      { name: "TypeScript", added: 12, removed: 0 },
      { name: "Markdown", added: 9, removed: 0 },
    ]);
    expect(day?.linesAdded).toBe(21);
  });

  test("leaves out what an exclude glob matches", async () => {
    const [day] = await count("noise", { exclude: ["docs/**"] });
    expect(day?.languages).toEqual([{ name: "TypeScript", added: 12, removed: 0 }]);
  });
});

describe("merges", () => {
  test("counts the merge as a commit with no lines, and the branch's commits with theirs", async () => {
    const [day] = await count("merges");
    expect(day?.commits).toBe(4);
    expect(day?.languages).toEqual([
      { name: "TypeScript", added: 15 + 25, removed: 0 },
      { name: "Markdown", added: 1, removed: 0 },
    ]);
  });
});

describe("bots", () => {
  test("leaves out Dependabot, the Actions bot and Tallied's own commits", async () => {
    const result = await count("bots");
    expect(result).toEqual([
      {
        date: "2026-03-06",
        commits: 1,
        linesAdded: 5,
        linesRemoved: 0,
        languages: [{ name: "TypeScript", added: 5, removed: 0 }],
        importedAdded: 0,
        importedRemoved: 0,
      },
    ]);
  });
});

describe("imports", () => {
  test(`counts ${IMPORT_THRESHOLD} lines as ordinary and moves a bigger commit's lines to the import totals`, async () => {
    const [day] = await count("imports");
    expect(day?.commits).toBe(3);
    expect(day?.languages).toEqual([{ name: "TypeScript", added: 5000, removed: 0 }]);
    expect(day?.importedAdded).toBe(5001);
    expect(day?.importedRemoved).toBe(5001);
  });
});

describe("readRepo", () => {
  test("leaves no temporary clone behind", async () => {
    await history("bots");
    const leftovers = (await readdir(tmpdir())).filter((name) => name.startsWith("tallied-read-"));
    expect(leftovers).toEqual([]);
  });
});

describe("dayIn", () => {
  test.each([
    ["2026-03-01T23:30:00-08:00", "UTC", "2026-03-02"],
    ["2026-03-01T23:30:00-08:00", "America/Los_Angeles", "2026-03-01"],
    ["2026-12-31T15:00:00Z", "Asia/Tokyo", "2027-01-01"],
  ])("puts %p in %p on %p", (instant, timezone, day) => {
    expect(dayIn(instant, timezone)).toBe(day);
  });
});

describe("countCommits on hand-written history", () => {
  const commit = (overrides: Partial<LogCommit>): LogCommit => ({
    sha: "a".repeat(40),
    parents: ["b".repeat(40)],
    authorEmail: ME.emails[0],
    authorName: "Octo Cat",
    authorDate: "2026-03-02T10:00:00Z",
    coAuthors: [],
    files: [{ path: "src/a.ts", added: 3, removed: 1 }],
    ...overrides,
  });
  const run = (commits: LogCommit[], options: Partial<CountOptions> = {}) =>
    countCommits(commits, IDENTITY, { ...OPTIONS, ...options });

  test.each([
    ["the noreply address with an ID", "1234567+octo-cat@users.noreply.github.com"],
    ["the older noreply address without an ID", "octo-cat@users.noreply.github.com"],
    ["a listed email in another case", "OCTO@Work.Example.com"],
  ])("counts %s as the user's", (_, authorEmail) => {
    expect(run([commit({ authorEmail })])[0]?.commits).toBe(1);
  });

  test.each([
    ["another login's noreply address", "99+octo-dog@users.noreply.github.com"],
    ["a bot noreply address", "49699333+dependabot[bot]@users.noreply.github.com"],
    ["an empty email", ""],
  ])("doesn't count %s", (_, authorEmail) => {
    expect(run([commit({ authorEmail })])).toEqual([]);
  });

  test("leaves out a bot by its name even with the user's email", () => {
    expect(run([commit({ authorName: "helper[bot]" })])).toEqual([]);
  });

  test("counts the user once when two of their addresses are on one commit", () => {
    const both = commit({ coAuthors: [`Octo <${ME.emails[1]}>`] });
    expect(run([both])[0]?.linesAdded).toBe(3);
  });

  test("gives no lines for a binary file or a path too long to check, but still counts the commit", () => {
    const day = run([
      commit({
        files: [
          { path: "img/logo.png", added: undefined, removed: undefined },
          { path: `${"a/".repeat(600)}x.ts`, added: 9, removed: 9 },
        ],
      }),
    ])[0];
    expect(day?.commits).toBe(1);
    expect(day?.linesAdded).toBe(0);
    expect(day?.languages).toEqual([]);
  });

  test("puts a file with no known language in Other", () => {
    expect(run([commit({ files: [{ path: "data/x.acme", added: 2, removed: 0 }] })])[0]?.languages).toEqual([
      { name: "Other", added: 2, removed: 0 },
    ]);
  });

  test("rounds split shares per language, and a day's lines are the sum of its languages", () => {
    const shared = commit({
      coAuthors: ["Mona <mona@example.com>", "Bo <bo@example.com>"],
      files: [
        { path: "a.ts", added: 10, removed: 0 },
        { path: "b.go", added: 10, removed: 0 },
      ],
    });
    const [day] = run([shared], { coAuthoredLines: "split" });
    expect(day?.languages.map((l) => l.added)).toEqual([3, 3]);
    expect(day?.linesAdded).toBe(6);
  });
});
