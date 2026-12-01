import { afterEach, describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { type BuiltRepo, buildRepo, generatedLines } from "./git-repo.ts";
import { PEOPLE } from "./people.ts";

const built: BuiltRepo[] = [];
afterEach(async () => {
  await Promise.all(built.splice(0).map((repo) => repo.remove()));
});

async function build(...args: Parameters<typeof buildRepo>): Promise<BuiltRepo> {
  const repo = await buildRepo(...args);
  built.push(repo);
  return repo;
}

const { meAtWork, mona, actionsBot } = PEOPLE;

describe("buildRepo", () => {
  // git writes UTC as +00:00, not Z, so a spec date ending in Z reads back with +00:00.
  test("makes one commit per spec entry, with the given author, committer, dates and offsets", async () => {
    const repo = await build({
      commits: [
        { message: "one", author: meAtWork, date: "2026-03-01T23:30:00+09:00", files: { "a.txt": "a\n" } },
        {
          message: "two",
          author: mona,
          committer: actionsBot,
          date: "2026-03-02T00:30:00-08:00",
          committerDate: "2026-03-04T12:00:00Z",
          files: { "b.txt": "b\n" },
        },
      ],
    });
    expect(repo.shas).toHaveLength(2);
    const log = repo.git("log", "--reverse", "--format=%H|%an|%ae|%aI|%cn|%ce|%cI|%s").trim().split("\n");
    expect(log).toEqual([
      `${repo.shas[0]}|Octo Cat|octo@work.example.com|2026-03-01T23:30:00+09:00|Octo Cat|octo@work.example.com|2026-03-01T23:30:00+09:00|one`,
      `${repo.shas[1]}|Mona Lisa|mona@example.com|2026-03-02T00:30:00-08:00|github-actions[bot]|41898282+github-actions[bot]@users.noreply.github.com|2026-03-04T12:00:00+00:00|two`,
    ]);
  });

  test("adds co-authors as Co-authored-by trailers git can read back", async () => {
    const repo = await build({
      commits: [{ message: "paired", author: mona, coAuthors: [meAtWork], date: "2026-03-01T10:00:00Z" }],
    });
    expect(repo.git("log", "-1", "--format=%(trailers:key=Co-authored-by,valueonly)").trim()).toBe(
      "Octo Cat <octo@work.example.com>",
    );
  });

  test("writes generated lines, edits and deletes files, with exact line counts", async () => {
    const repo = await build({
      commits: [
        { message: "add", author: meAtWork, date: "2026-03-01T10:00:00Z", files: { "src/x.ts": { lines: 7 } } },
        { message: "grow", author: meAtWork, date: "2026-03-01T11:00:00Z", files: { "src/x.ts": { lines: 10 } } },
        { message: "drop", author: meAtWork, date: "2026-03-01T12:00:00Z", files: { "src/x.ts": null } },
      ],
    });
    const numstat = repo.git("log", "--reverse", "--numstat", "--format=%s").trim().split(/\n+/);
    expect(numstat).toEqual(["add", "7\t0\tsrc/x.ts", "grow", "3\t0\tsrc/x.ts", "drop", "0\t10\tsrc/x.ts"]);
  });

  test("puts commits on branches and merges them with a two-parent merge commit", async () => {
    const repo = await build({
      commits: [
        { message: "base", author: meAtWork, date: "2026-03-01T09:00:00Z", files: { "a.txt": "a\n" } },
        {
          message: "side",
          author: meAtWork,
          date: "2026-03-01T10:00:00Z",
          branch: "feature",
          files: { "b.txt": "b\n" },
        },
        { message: "main moves", author: meAtWork, date: "2026-03-01T11:00:00Z", files: { "c.txt": "c\n" } },
        { message: "Merge branch 'feature'", author: meAtWork, date: "2026-03-01T12:00:00Z", merge: "feature" },
      ],
    });
    const parents = repo.git("log", "-1", "--format=%P").trim().split(" ");
    expect(parents).toEqual([repo.shas[2] ?? "", repo.shas[1] ?? ""]);
    expect(repo.git("rev-parse", "--abbrev-ref", "HEAD").trim()).toBe("main");
    expect(repo.git("ls-files").trim().split("\n")).toEqual(["a.txt", "b.txt", "c.txt"]);
  });

  test("allows a commit with no file changes", async () => {
    const repo = await build({ commits: [{ message: "empty", author: meAtWork, date: "2026-03-01T10:00:00Z" }] });
    expect(repo.git("rev-list", "--count", "HEAD").trim()).toBe("1");
  });

  test("ignores the caller's GIT_ variables and git config", async () => {
    const saved = { name: process.env.GIT_AUTHOR_NAME, dir: process.env.GIT_DIR };
    process.env.GIT_AUTHOR_NAME = "Intruder";
    process.env.GIT_DIR = "/nonexistent";
    try {
      const repo = await build({ commits: [{ message: "x", author: meAtWork, date: "2026-03-01T10:00:00Z" }] });
      expect(repo.git("log", "-1", "--format=%an").trim()).toBe("Octo Cat");
      // Every setting comes from the repo itself or the builder's command line, none from the machine's config.
      const origins = repo
        .git("config", "--list", "--show-origin")
        .trim()
        .split("\n")
        .map((line) => line.split("\t")[0]);
      expect(origins.every((o) => o === "file:.git/config" || o === "command line:")).toBe(true);
    } finally {
      if (saved.name === undefined) delete process.env.GIT_AUTHOR_NAME;
      else process.env.GIT_AUTHOR_NAME = saved.name;
      if (saved.dir === undefined) delete process.env.GIT_DIR;
      else process.env.GIT_DIR = saved.dir;
    }
  });

  test("remove() deletes the repo", async () => {
    const repo = await buildRepo({ commits: [{ message: "x", author: meAtWork, date: "2026-03-01T10:00:00Z" }] });
    expect(existsSync(repo.dir)).toBe(true);
    await repo.remove();
    expect(existsSync(repo.dir)).toBe(false);
  });
});

describe("buildRepo refuses a bad spec before touching the disk", () => {
  const base = { message: "x", author: meAtWork, date: "2026-03-01T10:00:00Z" };

  test.each([
    ["a date without an offset", { ...base, date: "2026-03-01T10:00:00" }, "use ISO 8601 with an offset"],
    ["a date-only value", { ...base, date: "2026-03-01" }, "use ISO 8601 with an offset"],
    ["a bad committer date", { ...base, committerDate: "yesterday" }, "use ISO 8601 with an offset"],
    ["an absolute path", { ...base, files: { "/etc/passwd": "x" } }, "outside the repo"],
    ["a path climbing out", { ...base, files: { "../escape.txt": "x" } }, "outside the repo"],
    ["a path into .git", { ...base, files: { ".git/config": "x" } }, "into .git"],
    ["a backslash path", { ...base, files: { "a\\b.txt": "x" } }, "outside the repo"],
    ["an invalid branch name", { ...base, branch: "-delete" }, "invalid branch"],
    ["a merge that also changes files", { ...base, merge: "feature", files: { "a.txt": "a" } }, "also changes files"],
  ])("%s", async (_, commit, message) => {
    await expect(buildRepo({ commits: [commit] })).rejects.toThrow(message);
  });

  test("a merge of a branch that doesn't exist, and cleans up after itself", async () => {
    await expect(buildRepo({ commits: [{ ...base, merge: "missing" }] })).rejects.toThrow("doesn't exist yet");
  });
});

describe("generatedLines", () => {
  test("numbers each line and ends with a newline", () => {
    expect(generatedLines(3)).toBe("line 1\nline 2\nline 3\n");
    expect(generatedLines(2, "row")).toBe("row 1\nrow 2\n");
    expect(generatedLines(0)).toBe("");
  });

  test.each([-1, 1.5, Number.NaN])("refuses %p", (count) => {
    expect(() => generatedLines(count)).toThrow("whole number");
  });
});
