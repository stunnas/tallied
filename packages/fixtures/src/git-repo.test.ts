import { afterEach, describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { type BuiltRepo, buildRepo, type CommitSpec, generatedLines, TEMP_PREFIX, utcAsZ } from "./git-repo.ts";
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

/** The builder's temp folders that exist right now. */
async function tempFolders(): Promise<string[]> {
  return (await readdir(tmpdir())).filter((name) => name.startsWith(TEMP_PREFIX)).sort();
}

/** Runs a build that must fail, and returns its error after checking it left no temp folder behind. */
async function failedBuild(commits: readonly CommitSpec[]): Promise<Error> {
  const before = await tempFolders();
  const error = await buildRepo({ commits }).then(
    () => new Error("expected the build to fail"),
    (e: unknown) => (e instanceof Error ? e : new Error(String(e))),
  );
  expect(await tempFolders()).toEqual(before);
  return error;
}

const { meAtWork, mona, actionsBot } = PEOPLE;
const base = { message: "x", author: meAtWork, date: "2026-03-01T10:00:00Z" };

describe("buildRepo", () => {
  // Git versions write UTC as "+00:00" or "Z"; utcAsZ makes both read as "Z".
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
    const log = utcAsZ(repo.git("log", "--reverse", "--format=%H|%an|%ae|%aI|%cn|%ce|%cI|%s"))
      .trim()
      .split("\n");
    expect(log).toEqual([
      `${repo.shas[0]}|Octo Cat|octo@work.example.com|2026-03-01T23:30:00+09:00|Octo Cat|octo@work.example.com|2026-03-01T23:30:00+09:00|one`,
      `${repo.shas[1]}|Mona Lisa|mona@example.com|2026-03-02T00:30:00-08:00|github-actions[bot]|41898282+github-actions[bot]@users.noreply.github.com|2026-03-04T12:00:00Z|two`,
    ]);
  });

  test("adds co-authors as Co-authored-by trailers git can read back", async () => {
    const repo = await build({ commits: [{ ...base, author: mona, coAuthors: [meAtWork] }] });
    expect(repo.git("log", "-1", "--format=%(trailers:key=Co-authored-by,valueonly)").trim()).toBe(
      "Octo Cat <octo@work.example.com>",
    );
  });

  test("writes generated lines with their prefix, edits and deletes files, with exact line counts", async () => {
    const repo = await build({
      commits: [
        { ...base, message: "add", files: { "src/x.ts": { lines: 2, prefix: "row" } } },
        { ...base, message: "grow", files: { "src/x.ts": { lines: 5, prefix: "row" } } },
        { ...base, message: "drop", files: { "src/x.ts": null } },
      ],
    });
    expect(repo.git("show", `${repo.shas[1]}:src/x.ts`)).toBe("row 1\nrow 2\nrow 3\nrow 4\nrow 5\n");
    const numstat = repo.git("log", "--reverse", "--numstat", "--format=%s").trim().split(/\n+/);
    expect(numstat).toEqual(["add", "2\t0\tsrc/x.ts", "grow", "3\t0\tsrc/x.ts", "drop", "0\t5\tsrc/x.ts"]);
  });

  test("puts commits on branches, returns to an existing branch, and merges with two-parent commits", async () => {
    const repo = await build({
      commits: [
        { ...base, message: "base", files: { "a.txt": "a\n" } },
        { ...base, message: "side one", branch: "feature", files: { "b.txt": "b\n" } },
        { ...base, message: "fix on another branch", branch: "fix/typo", files: { "c.txt": "c\n" } },
        { ...base, message: "side two", branch: "feature", files: { "d.txt": "d\n" } },
        { ...base, message: "take the fix into feature", branch: "feature", merge: "fix/typo" },
        { ...base, message: "Merge branch 'feature'", merge: "feature" },
      ],
    });
    const parents = (sha: string | undefined) =>
      repo
        .git("log", "-1", "--format=%P", sha ?? "")
        .trim()
        .split(" ");
    expect(parents(repo.shas[4])).toEqual([repo.shas[3] ?? "", repo.shas[2] ?? ""]);
    expect(parents(repo.shas[5])).toEqual([repo.shas[0] ?? "", repo.shas[4] ?? ""]);
    expect(repo.git("rev-parse", "--abbrev-ref", "HEAD").trim()).toBe("main");
    expect(repo.git("ls-files").trim().split("\n")).toEqual(["a.txt", "b.txt", "c.txt", "d.txt"]);
  });

  test("accepts paths using every allowed kind of character", async () => {
    const files = { "Src/My_File.ts": "a\n", "notes/a~b.txt": "b\n", "v1.2-final.md": "c\n" };
    const repo = await build({ commits: [{ ...base, files }] });
    expect(repo.git("ls-files").trim().split("\n")).toEqual(Object.keys(files).sort());
  });

  test("allows a commit with no file changes", async () => {
    const repo = await build({ commits: [base] });
    expect(repo.git("rev-list", "--count", "HEAD").trim()).toBe("1");
  });

  test("accepts edge dates that are real: the widest offsets and 29 February in a leap year", async () => {
    const repo = await build({
      commits: [
        { ...base, date: "2026-03-01T10:00:00+14:00" },
        { ...base, date: "2026-03-01T10:00:00-12:00" },
        { ...base, date: "2028-02-29T00:00:00Z" },
      ],
    });
    expect(repo.shas).toHaveLength(3);
  });

  test("remove() deletes the repo and the temp folder that holds it", async () => {
    const repo = await build({ commits: [base] });
    expect(existsSync(dirname(repo.dir))).toBe(true);
    await repo.remove();
    expect(existsSync(repo.dir)).toBe(false);
    expect(existsSync(dirname(repo.dir))).toBe(false);
  });
});

describe("buildRepo shuts out the machine's git setup", () => {
  test("a hostile global config, hook and GIT_ variables change nothing", async () => {
    // A home folder whose git config signs commits (which would fail with no key), converts line endings and runs a
    // pre-commit hook that always fails; plus GIT_ variables that would point git at another repo and pass it that
    // failing hook through the environment.
    const home = await mkdtemp(join(tmpdir(), "tallied-hostile-home-"));
    const hooks = join(home, "hooks");
    await mkdir(hooks);
    await writeFile(join(hooks, "pre-commit"), "#!/bin/sh\nexit 1\n", { mode: 0o755 });
    const config = `[commit]\n\tgpgsign = true\n[core]\n\tautocrlf = true\n\thooksPath = ${hooks.replaceAll("\\", "/")}\n[user]\n\tname = Intruder\n`;
    await writeFile(join(home, ".gitconfig"), config);
    await mkdir(join(home, ".config", "git"), { recursive: true });
    await writeFile(join(home, ".config", "git", "config"), config);
    // Global attributes that would turn CRLF into LF, and a global ignore rule that would skip every file.
    await writeFile(join(home, ".config", "git", "attributes"), "* text\n");
    await writeFile(join(home, ".config", "git", "ignore"), "*\n");

    const keys = [
      "HOME",
      "USERPROFILE",
      "XDG_CONFIG_HOME",
      "GIT_DIR",
      "GIT_CONFIG_COUNT",
      "GIT_CONFIG_KEY_0",
      "GIT_CONFIG_VALUE_0",
    ] as const;
    const saved = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
    Object.assign(process.env, {
      HOME: home,
      USERPROFILE: home,
      XDG_CONFIG_HOME: join(home, ".config"),
      GIT_DIR: join(home, "nowhere"),
      // Config passed through the environment, which only dropping GIT_ variables shuts out.
      GIT_CONFIG_COUNT: "1",
      GIT_CONFIG_KEY_0: "core.hooksPath",
      GIT_CONFIG_VALUE_0: hooks.replaceAll("\\", "/"),
    });
    try {
      const repo = await build({ commits: [{ ...base, files: { "crlf.txt": "a\r\nb\r\n", "kept.txt": "k\n" } }] });
      expect(repo.git("ls-files").trim().split("\n")).toEqual(["crlf.txt", "kept.txt"]);
      expect(repo.git("log", "-1", "--format=%an|%G?").trim()).toBe("Octo Cat|N");
      expect(repo.git("show", "HEAD:crlf.txt")).toBe("a\r\nb\r\n");
      const origins = repo
        .git("config", "--list", "--show-origin")
        .trim()
        .split("\n")
        .map((line) => line.split("\t")[0]);
      expect(origins.every((o) => o === "file:.git/config" || o === "command line:")).toBe(true);
      // git labels config passed through the environment "command line:" too, so check the hook path directly.
      expect(repo.git("config", "--list").toLowerCase()).not.toContain("core.hookspath=");
    } finally {
      for (const key of keys) {
        const value = saved[key];
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
      await rm(home, { recursive: true, force: true });
    }
  });
});

describe("buildRepo refuses a bad spec and leaves nothing on disk", () => {
  test.each<[string, CommitSpec, string]>([
    ["a date without an offset", { ...base, date: "2026-03-01T10:00:00" }, "real ISO 8601 time"],
    ["a date-only value", { ...base, date: "2026-03-01" }, "real ISO 8601 time"],
    ["a month out of range", { ...base, date: "2026-13-01T10:00:00Z" }, "real ISO 8601 time"],
    ["a day that doesn't exist", { ...base, date: "2026-02-31T10:00:00Z" }, "real ISO 8601 time"],
    ["an hour out of range", { ...base, date: "2026-03-01T25:00:00Z" }, "real ISO 8601 time"],
    ["an offset out of range", { ...base, date: "2026-03-01T10:00:00+15:00" }, "real ISO 8601 time"],
    ["an offset past +14:00", { ...base, date: "2026-03-01T10:00:00+14:30" }, "real ISO 8601 time"],
    ["a negative offset past -12:00", { ...base, date: "2026-03-01T10:00:00-12:30" }, "real ISO 8601 time"],
    ["a negative offset of -13:00", { ...base, date: "2026-03-01T10:00:00-13:00" }, "real ISO 8601 time"],
    ["offset minutes out of range", { ...base, date: "2026-03-01T10:00:00+05:60" }, "real ISO 8601 time"],
    ["a minute out of range", { ...base, date: "2026-03-01T10:60:00Z" }, "real ISO 8601 time"],
    ["a second out of range", { ...base, date: "2026-03-01T10:00:60Z" }, "real ISO 8601 time"],
    ["a bad committer date", { ...base, committerDate: "yesterday" }, "real ISO 8601 time"],
    ["an absolute path", { ...base, files: { "/etc/passwd": "x" } }, "absolute path"],
    ["a backslash path", { ...base, files: { "a\\b.txt": "x" } }, "backslash"],
    ["a path climbing out", { ...base, files: { "../escape.txt": "x" } }, '".." part'],
    ["an empty path part", { ...base, files: { "a//b.txt": "x" } }, '".." part'],
    ["a leading ./", { ...base, files: { "./a.txt": "x" } }, '".." part'],
    ["an empty path", { ...base, files: { "": "x" } }, '".." part'],
    ["a path into .git", { ...base, files: { ".git/config": "x" } }, "into .git"],
    [
      "a path into .GIT, which reaches .git on macOS and Windows",
      { ...base, files: { ".GIT/config": "x" } },
      "into .git",
    ],
    ["a path into .git. (Windows drops the dot)", { ...base, files: { ".git./config": "x" } }, "Windows drops"],
    ["a part ending in a dot", { ...base, files: { "notes./a.txt": "x" } }, "Windows drops"],
    ["a part ending in a space", { ...base, files: { "notes /a.txt": "x" } }, "character other than"],
    [
      "an NTFS stream name that reaches .git",
      { ...base, files: { ".git::$INDEX_ALLOCATION/config": "x" } },
      "character other than",
    ],
    ["a zero-width character HFS+ ignores", { ...base, files: { ".g\u200cit/config": "x" } }, "character other than"],
    ["a control character", { ...base, files: { "a\u0001b.txt": "x" } }, "character other than"],
    ["a Windows short name for .git", { ...base, files: { "GIT~1/config": "x" } }, "into .git"],
    ["an invalid branch name", { ...base, branch: "-delete" }, "invalid branch"],
    ["a branch with an empty part", { ...base, branch: "a//b" }, "invalid branch"],
    ["a branch ending in a slash", { ...base, branch: "feature/" }, "invalid branch"],
    ["a merge that also changes files", { ...base, merge: "feature", files: { "a.txt": "a" } }, "also changes files"],
    ["a merge of a branch that doesn't exist yet", { ...base, merge: "missing" }, "doesn't exist yet"],
    ["a merge of a branch into itself", { ...base, branch: "feature", merge: "feature" }, "into itself"],
  ])("%s", async (_, commit, message) => {
    expect((await failedBuild([commit])).message).toContain(message);
  });

  test.each<[string, CommitSpec]>([
    ["on another branch", { ...base, branch: "feature" }],
    ["a merge into another branch", { ...base, branch: "feature", merge: "main" }],
  ])("a first commit %s", async (_, commit) => {
    expect((await failedBuild([commit])).message).toContain("the first commit must be on main");
  });

  test("an empty spec", async () => {
    expect((await failedBuild([])).message).toBe("A fixture needs at least one commit");
  });
});

describe("buildRepo reports a git failure and cleans up", () => {
  test("deleting a file that doesn't exist", async () => {
    const error = await failedBuild([{ ...base, files: { "nope.txt": null } }]);
    expect(error.message).toStartWith("git rm --quiet -- nope.txt failed while building a fixture: ");
    expect(error.cause).toBeDefined();
  });

  test("a merge with nothing to merge right after switching branches", async () => {
    // main has M; feature has F and F2; a new branch "other" starts from main's tip M, so merging main into it makes
    // no commit, and the HEAD it leaves (M) is not the last spec commit (F2).
    const error = await failedBuild([
      { ...base, message: "base" },
      { ...base, message: "F", branch: "feature" },
      { ...base, message: "M", branch: "main", files: { "m.txt": "m\n" } },
      { ...base, message: "F2", branch: "feature", files: { "f.txt": "f\n" } },
      { ...base, message: "merge main into other", branch: "other", merge: "main" },
    ]);
    expect(error.message).toContain("which is already merged, so it made no commit");
  });

  test("a merge of an already-merged branch right after switching to an older branch", async () => {
    const error = await failedBuild([
      { ...base, message: "base" },
      { ...base, message: "f1", branch: "feature" },
      { ...base, message: "g1", branch: "other" },
      { ...base, message: "merge main into feature", branch: "feature", merge: "main" },
    ]);
    expect(error.message).toContain("which is already merged, so it made no commit");
  });

  test("a merge with nothing to merge, which git would turn into no commit", async () => {
    const error = await failedBuild([
      { ...base, message: "base" },
      { ...base, message: "branch", branch: "feature" },
      { ...base, message: "back on main", branch: "main", files: { "a.txt": "a\n" } },
      { ...base, message: "merge main into feature", branch: "feature", merge: "main" },
      { ...base, message: "merge main again", branch: "feature", merge: "main" },
    ]);
    expect(error.message).toContain("which is already merged, so it made no commit");
  });
});

describe("utcAsZ", () => {
  test("writes git's +00:00 as Z and leaves other offsets and text alone", () => {
    expect(utcAsZ("a|2026-03-04T12:00:00+00:00|b")).toBe("a|2026-03-04T12:00:00Z|b");
    expect(utcAsZ("2026-03-04T12:00:00Z")).toBe("2026-03-04T12:00:00Z");
    expect(utcAsZ("2026-03-02T00:30:00-08:00 2026-03-02T00:30:00+09:00")).toBe(
      "2026-03-02T00:30:00-08:00 2026-03-02T00:30:00+09:00",
    );
    expect(utcAsZ("version +00:00 note")).toBe("version +00:00 note");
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
