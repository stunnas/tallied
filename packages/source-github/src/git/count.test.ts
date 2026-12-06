// The git half against the standard fixture repos: each scenario is built, cloned over file:// as a blobless partial
// clone, as a run clones over https, and counted; every number is the one its spec makes obvious.
import { afterAll, describe, expect, spyOn, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { IMPORT_THRESHOLD, sizeBin } from "@tallied/core";
import { type BuiltRepo, buildRepo, ME, SCENARIOS, type ScenarioName } from "@tallied/fixtures";
import { type CountOptions, countCommits, type GitDay, usersCommit } from "./count.ts";
import type { LogCommit } from "./log.ts";
import { cloneArgs, isGithubRemote, ReadRepoError, readRepo } from "./read-repo.ts";

const IDENTITY = { emails: [...ME.emails], login: ME.login };
const OPTIONS: CountOptions = { timezone: "UTC", coAuthoredLines: "none", exclude: [] };

const built = new Map<ScenarioName, BuiltRepo>();
const histories = new Map<ScenarioName, LogCommit[]>();
async function history(name: ScenarioName): Promise<LogCommit[]> {
  const cached = histories.get(name);
  if (cached !== undefined) return cached;
  const repo = await buildRepo(SCENARIOS[name].spec);
  built.set(name, repo);
  // A fixture serves partial clones only when asked to, as GitHub always does.
  repo.git("config", "uploadpack.allowFilter", "true");
  const commits = await readRepo({ remote: `file://${repo.dir}`, allowLocal: true });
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

  test("gives each day its lines, and puts the rebased commit on its author date, 3 March", async () => {
    const text = (added: number) => [{ name: "Text", added, removed: 0 }];
    const day = (date: string, commits: number) => ({
      date,
      commits,
      linesAdded: commits,
      linesRemoved: 0,
      languages: text(commits),
      importedAdded: 0,
      importedRemoved: 0,
    });
    expect(await count("timeZones", { timezone: "Asia/Tokyo" })).toMatchObject([
      day("2026-03-02", 2),
      day("2026-03-03", 1),
    ]);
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
    expect(day?.linesAdded).toBe(12);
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
        testLines: 0,
        // The bots' chore and ci commits are left out before their types are read.
        commitHours: { "9": 1 },
        commitTypes: { feat: 1 },
        commitSizes: [1, 0, 0, 0, 0, 0],
        subjectLengths: [1, 0, 0, 0, 0],
        commitTimes: [Date.parse("2026-03-06T09:00:00Z")],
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
  test("clones blobless and without a checkout", () => {
    expect(cloneArgs("x")).toEqual(["clone", "--quiet", "--filter=blob:none", "--no-checkout", "--", "x", "repo"]);
  });

  test.each([
    "https://github.com/octo/repo",
    "https://github.com/octo/repo.git",
    "https://github.com/octo-org/my.repo_x-1",
  ])("accepts %p for a token", (remote) => {
    expect(isGithubRemote(remote)).toBe(true);
  });

  test("clones over file:// as a partial clone, with readRepo's own arguments", async () => {
    await history("bots");
    const repo = built.get("bots") as BuiltRepo;
    const scratch = await mkdtemp(join(tmpdir(), "tallied-partial-"));
    try {
      const env = { PATH: process.env.PATH, HOME: scratch, GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: "/dev/null" };
      execFileSync("git", cloneArgs(`file://${repo.dir}`), { cwd: scratch, env });
      const promisor = execFileSync("git", ["config", "remote.origin.promisor"], { cwd: join(scratch, "repo"), env });
      expect(promisor.toString().trim()).toBe("true");
    } finally {
      await rm(scratch, { recursive: true, force: true });
    }
  });

  test("leaves its work folder empty, after a read and after a failed one", async () => {
    await history("bots");
    const root = await mkdtemp(join(tmpdir(), "tallied-root-"));
    try {
      const repo = built.get("bots") as BuiltRepo;
      await readRepo({ remote: `file://${repo.dir}`, workRoot: root, allowLocal: true });
      expect(await readdir(root)).toEqual([]);
      await expect(readRepo({ remote: join(root, "no-such-repo"), workRoot: root, allowLocal: true })).rejects.toThrow(
        ReadRepoError,
      );
      expect(await readdir(root)).toEqual([]);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  test("reports a failure without the remote or git's output", async () => {
    const remote = join(tmpdir(), "acme-secret-project-does-not-exist");
    const error = await readRepo({ remote, allowLocal: true }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ReadRepoError);
    expect(String((error as Error).message)).not.toContain("acme-secret-project");
    expect(Object.keys(error as object)).not.toContain("stderr");
  });

  test.each([
    ["a local path", "/tmp/repo"],
    ["another host", "https://example.com/octo/repo"],
    ["ssh", "git@github.com:octo/repo.git"],
    ["a path that starts with a dash", "-uhttps://github.com/octo/repo"],
    ["a github.com address with extra parts", "https://github.com/octo/repo/tree/main"],
  ])("refuses %s, with a token or without, before running git", async (_, remote) => {
    await expect(readRepo({ remote, token: "dummy" })).rejects.toThrow(/must be an https:\/\/github\.com/);
    await expect(readRepo({ remote })).rejects.toThrow(/must be an https:\/\/github\.com/);
  });

  // A POSIX shell stands in for git here, so this one test doesn't run on Windows.
  test.skipIf(process.platform === "win32")(
    "reports a log it can't parse as a read error that names nothing",
    async () => {
      await history("bots");
      const repo = built.get("bots") as BuiltRepo;
      // A shell on PATH named git that answers every log with output that isn't Tallied's format.
      const bin = await mkdtemp(join(tmpdir(), "tallied-fakegit-"));
      try {
        const real = execFileSync("sh", ["-c", "command -v git"]).toString().trim();
        await Bun.write(
          join(bin, "git"),
          `#!/bin/sh\nfor a in "$@"; do [ "$a" = log ] && { printf 'not a log'; exit 0; }; done\nexec "${real}" "$@"\n`,
        );
        execFileSync("chmod", ["+x", join(bin, "git")]);
        const path = process.env.PATH;
        process.env.PATH = `${bin}${delimiter}${path}`;
        try {
          const error = await readRepo({ remote: `file://${repo.dir}`, allowLocal: true }).catch((e: unknown) => e);
          expect(error).toBeInstanceOf(ReadRepoError);
          expect(String((error as Error).message)).toBe(
            "couldn't read a repo's history (log: git log output has a commit without its header's end)",
          );
        } finally {
          process.env.PATH = path;
        }
      } finally {
        await rm(bin, { recursive: true, force: true });
      }
    },
  );

  test("refuses a local path with a token, even for a test's own read", async () => {
    await expect(readRepo({ remote: "/tmp/repo", token: "dummy", allowLocal: true })).rejects.toThrow(
      /must be an https:\/\/github\.com/,
    );
  });

  test.each(Object.keys(SCENARIOS) as ScenarioName[])(
    "on %p, reading files only for the user's commits, one commit per call, counts the same as reading them all",
    async (name) => {
      await history(name);
      const repo = built.get(name) as BuiltRepo;
      const selected = await readRepo({
        remote: `file://${repo.dir}`,
        allowLocal: true,
        select: usersCommit(IDENTITY),
        commitsPerCall: 1,
      });
      for (const options of [
        OPTIONS,
        { ...OPTIONS, coAuthoredLines: "split" as const },
        { ...OPTIONS, coAuthoredLines: "full" as const, exclude: ["docs/**", "*.md"] },
      ]) {
        expect(countCommits(selected, IDENTITY, options)).toEqual(await count(name, options));
      }
      expect(selected.every((commit) => usersCommit(IDENTITY)(commit))).toBe(true);
    },
  );
});

describe("commit style on the fixtures", () => {
  const hours = (entries: Record<number, number>): Record<string, number> => ({ ...entries });

  test("puts each commit in its hour and day in the configured zone, with its type", async () => {
    // Tokyo: 00:30 and 16:30 on 2 March (the second is 23:30 in LA on the 1st), and 18:00 on the 3rd.
    const days = await count("timeZones", { timezone: "Asia/Tokyo" });
    expect(days.map((day) => [day.date, day.commitHours, day.commitTypes, day.commitSizes])).toEqual([
      ["2026-03-02", hours({ 0: 1, 16: 1 }), { feat: 2 }, [2, 0, 0, 0, 0, 0]],
      ["2026-03-03", hours({ 18: 1 }), { fix: 1 }, [1, 0, 0, 0, 0, 0]],
    ]);
    expect([...(days[0]?.commitTimes ?? [])].sort()).toEqual(
      [Date.parse("2026-03-02T00:30:00+09:00"), Date.parse("2026-03-01T23:30:00-08:00")].sort(),
    );
  });

  test("sizes a commit by its counted lines only: no lockfiles, vendor/ or dist/, and no excluded paths", async () => {
    // 12 lines of src/ and 9 of docs/ count; the lockfiles, vendor/ and dist/ lines would put it in the 1,000-5,000 bin.
    expect((await count("noise"))[0]?.commitSizes).toEqual([0, 1, 0, 0, 0, 0]);
    // Without src/, 9 lines of docs/ are left: the 1-9 bin.
    expect((await count("noise", { exclude: ["src/**"] }))[0]?.commitSizes).toEqual([1, 0, 0, 0, 0, 0]);
    expect((await count("noise", { exclude: ["src/**", "docs/**"] }))[0]?.commitSizes).toEqual([0, 0, 0, 0, 0, 0]);
  });

  test("types a merge as none and gives it no size, and sizes the branch's commits by their lines", async () => {
    const [day] = await count("merges");
    expect(day?.commitTypes).toEqual({ chore: 1, feat: 2, none: 1 });
    expect(day?.commitSizes).toEqual([1, 2, 0, 0, 0, 0]);
    expect(day?.commitHours).toEqual(hours({ 9: 1, 10: 1, 11: 1, 12: 1 }));
  });

  test("puts a commit at the import line in the 1,000-5,000 bin and the ones over it in the last", async () => {
    const [day] = await count("imports");
    expect(day?.commitSizes).toEqual([0, 0, 0, 0, 1, 2]);
    expect(day?.commitTypes).toEqual({ feat: 1, chore: 1, refactor: 1 });
    expect([sizeBin(IMPORT_THRESHOLD), sizeBin(IMPORT_THRESHOLD + 1)]).toEqual([4, 5]);
  });
});

describe("countCommits on hand-written history", () => {
  const commit = (overrides: Partial<LogCommit>): LogCommit => ({
    sha: "a".repeat(40),
    parents: ["b".repeat(40)],
    authorEmail: ME.emails[0],
    authorName: "Octo Cat",
    authorDate: "2026-03-02T10:00:00Z",
    subject: "fix: a change",
    coAuthors: [],
    files: [{ path: "src/a.ts", added: 3, removed: 1 }],
    ...overrides,
  });
  const run = (commits: LogCommit[], options: Partial<CountOptions> = {}) =>
    countCommits(commits, IDENTITY, { ...OPTIONS, ...options });

  describe("attribution", () => {
    const sha = "c".repeat(40);
    const other = { emails: [], login: ME.login, attributed: new Set([sha]) };
    const elsewhere = (overrides: Partial<LogCommit> = {}) =>
      commit({ sha, authorEmail: "octo@unlisted.example.com", ...overrides });

    test("counts a commit GitHub attributes to the user, with no address given, and only that commit", () => {
      const commits = [elsewhere(), elsewhere({ sha: "d".repeat(40) })];
      expect(countCommits(commits, other, OPTIONS).map((d) => [d.commits, d.linesAdded])).toEqual([[1, 3]]);
      expect(commits.filter(usersCommit(other)).map((c) => c.sha)).toEqual([sha]);
      expect(countCommits(commits, { emails: [], login: ME.login }, OPTIONS)).toEqual([]);
    });

    test("takes the attributed author as the user for co-authors: someone else on it makes it co-authored", () => {
      const paired = elsewhere({
        coAuthors: ["Mona <mona@example.com>"],
        files: [{ path: "src/a.ts", added: 4, removed: 0 }],
      });
      const lines = (coAuthoredLines: CountOptions["coAuthoredLines"]) =>
        countCommits([paired], other, { ...OPTIONS, coAuthoredLines })[0]?.linesAdded;
      expect([lines("none"), lines("split"), lines("full")]).toEqual([0, 2, 4]);
    });

    test("still leaves out a bot's commit, attributed or not", () => {
      const bot = elsewhere({ authorName: "helper[bot]", authorEmail: "1+helper[bot]@users.noreply.github.com" });
      expect(countCommits([bot], other, OPTIONS)).toEqual([]);
    });
  });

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

  test("stops when the zone gives no hour for a date it can place on a day", () => {
    const original = Intl.DateTimeFormat.prototype.formatToParts;
    const spy = spyOn(Intl.DateTimeFormat.prototype, "formatToParts").mockImplementation(function (
      this: Intl.DateTimeFormat,
      date?: Date | number,
    ) {
      const parts = original.call(this, date);
      return this.resolvedOptions().hour === undefined ? parts : parts.filter((part) => part.type !== "hour");
    });
    try {
      expect(() => run([commit({})])).toThrow("couldn't read a commit's hour in the configured time zone");
    } finally {
      spy.mockRestore();
    }
  });

  test("counts the lines in test files apart, within the day's lines and with the co-author share", () => {
    const tested = commit({
      files: [
        { path: "src/a.ts", added: 6, removed: 2 },
        { path: "src/a.test.ts", added: 3, removed: 1 },
        { path: "tests/helpers.py", added: 2, removed: 0 },
      ],
    });
    expect(run([tested])[0]).toMatchObject({ linesAdded: 11, linesRemoved: 3, testLines: 6 });
    const split = commit({ coAuthors: ["Mona <mona@example.com>"], files: tested.files });
    expect(run([split], { coAuthoredLines: "split" })[0]?.testLines).toBe(3);
    // A third of a line in each of two test files rounds to no lines in either language, but to one test line on its
    // own: the day's test lines are kept within its lines.
    const thirds = commit({
      coAuthors: ["Mona <mona@example.com>", "Bo <bo@example.com>"],
      files: [
        { path: "a.test.ts", added: 1, removed: 0 },
        { path: "test_x.py", added: 1, removed: 0 },
      ],
    });
    expect(run([thirds], { coAuthoredLines: "split" })[0]).toMatchObject({
      linesAdded: 0,
      linesRemoved: 0,
      testLines: 0,
    });
    // An import's lines are in no language, so none of them are test lines either.
    const imported = commit({ files: [{ path: "tests/big.ts", added: 6000, removed: 0 }] });
    expect(run([imported])[0]?.testLines).toBe(0);
  });

  test("types every merge as none, even one whose subject is a Conventional Commit", () => {
    const merge = commit({ parents: ["b".repeat(40), "c".repeat(40)], subject: "feat: add cards (#12)" });
    expect(run([merge])[0]?.commitTypes).toEqual({ none: 1 });
  });

  test("bins each non-merge commit's subject by its length, and gives a merge none", () => {
    const subjects = ["fix: a", "x".repeat(49), "x".repeat(50), "x".repeat(120)];
    const commits = subjects.map((subject, i) => commit({ sha: String(i).repeat(40), subject }));
    const merge = commit({ sha: "m".repeat(40), parents: ["b".repeat(40), "c".repeat(40)], subject: "x".repeat(80) });
    expect(run([...commits, merge])[0]?.subjectLengths).toEqual([1, 1, 1, 0, 1]);
  });

  test("sizes a co-authored commit that gives no lines, and gives a binary-only commit no size", () => {
    const paired = commit({ coAuthors: ["Mona <mona@example.com>"] });
    const binary = commit({
      sha: "c".repeat(40),
      files: [{ path: "img/logo.png", added: undefined, removed: undefined }],
    });
    const [day] = run([paired, binary]);
    expect(day).toMatchObject({ commits: 2, linesAdded: 0, commitSizes: [1, 0, 0, 0, 0, 0], commitTypes: { fix: 2 } });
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

  test("counts a .tsx file as TypeScript, in one entry with a .ts file the same day", () => {
    const files = [
      { path: "src/a.ts", added: 3, removed: 1 },
      { path: "src/B.tsx", added: 4, removed: 2 },
    ];
    expect(run([commit({ files })])[0]?.languages).toEqual([{ name: "TypeScript", added: 7, removed: 3 }]);
  });

  test("puts a file with no known language in Other", () => {
    expect(run([commit({ files: [{ path: "data/x.acme", added: 2, removed: 0 }] })])[0]?.languages).toEqual([
      { name: "Other", added: 2, removed: 0 },
    ]);
  });

  test("gives a merge no lines even when git lists files for it", () => {
    const merge = commit({ parents: ["b".repeat(40), "c".repeat(40)] });
    expect(run([merge])[0]).toMatchObject({ commits: 1, linesAdded: 0, importedAdded: 0, importedRemoved: 0 });
  });

  test("judges the import threshold on counted lines only, after lockfiles are left out", () => {
    const files = [
      { path: "src/a.ts", added: 4000, removed: 0 },
      { path: "bun.lock", added: 3000, removed: 0 },
    ];
    const [day] = run([commit({ files })]);
    expect(day?.linesAdded).toBe(4000);
    expect(day?.importedAdded).toBe(0);
  });

  test("judges the import threshold before the co-author share, then shares the imported lines", () => {
    const big = commit({ coAuthors: ["Mona <mona@example.com>"], files: [{ path: "a.ts", added: 6000, removed: 0 }] });
    const [day] = run([big], { coAuthoredLines: "split" });
    expect(day?.linesAdded).toBe(0);
    expect(day?.importedAdded).toBe(3000);
  });

  test("doesn't treat a bot or an empty co-author as another person", () => {
    const tooled = commit({
      coAuthors: ["helper[bot] <1+helper[bot]@users.noreply.github.com>", "Some Tool[bot] <tool@example.com>", "<>"],
    });
    expect(run([tooled])[0]?.linesAdded).toBe(3);
  });

  test("takes a co-author value with no angle brackets as the email", () => {
    const bare = commit({ authorEmail: "mona@example.com", coAuthors: [ME.emails[0] ?? ""] });
    // Split between Mona and the user: the bare value is read as the user's address, not as a third person.
    expect(run([bare], { coAuthoredLines: "split" })[0]).toMatchObject({ commits: 1, linesAdded: 2 });
  });

  test("leaves out a bot's commit even when the user is a co-author", () => {
    const bot = commit({
      authorName: "dependabot[bot]",
      authorEmail: "49699333+dependabot[bot]@users.noreply.github.com",
      coAuthors: [`Octo <${ME.emails[0]}>`],
    });
    expect(run([bot])).toEqual([]);
  });

  test("skips a commit whose date won't parse, and counts the rest", () => {
    const bad = commit({ authorDate: "not a date" });
    expect(run([bad, commit({})])).toHaveLength(1);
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
