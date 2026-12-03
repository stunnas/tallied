// Runs real git against a bare repo in a temporary folder, standing in for the user's repo on GitHub.
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AUTHOR, BRANCH, commandOf, type WriteInput, writeBranch } from "./write-branch.ts";

let root = "";
let remote = "";
let files = "";
let work = "";

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "tallied-write-test-"));
  remote = join(root, "remote.git");
  files = join(root, "files");
  work = join(root, "work");
  await mkdir(work);
  execFileSync("git", ["init", "--quiet", "--bare", remote]);
  await mkdir(join(files, "cards"), { recursive: true });
  await writeFile(join(files, "tallied.json"), '{"day":1}\n');
  await writeFile(join(files, "cards", "a.svg"), "<svg/>\n");
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

const write = (input: WriteInput) => writeBranch({ ...input, workRoot: work, allowLocal: true });
const git = (...args: string[]) => execFileSync("git", ["-C", remote, ...args], { encoding: "utf8" }).trim();

describe("writeBranch", () => {
  test("the first run starts the orphan branch with the files, as the bot", async () => {
    const result = await write({ filesDir: files, remote, date: "2026-12-02" });
    expect(result.changed).toBe(true);
    expect(git("log", "--format=%an <%ae>|%s", BRANCH)).toBe(`${AUTHOR}|chore(tallied): update stats for 2026-12-02`);
    expect(git("ls-tree", "-r", "--name-only", BRANCH).split("\n")).toEqual(["cards/a.svg", "tallied.json"]);
    expect(git("rev-list", "--count", BRANCH)).toBe("1");
  });

  test("a run with the same files makes no commit", async () => {
    await write({ filesDir: files, remote, date: "2026-12-02" });
    expect(await write({ filesDir: files, remote, date: "2026-12-03" })).toEqual({ changed: false });
    expect(git("rev-list", "--count", BRANCH)).toBe("1");
  });

  test("a changed run adds one commit on top, and files it no longer has are removed", async () => {
    await write({ filesDir: files, remote, date: "2026-12-02" });
    await rm(join(files, "cards"), { recursive: true });
    await writeFile(join(files, "tallied.json"), '{"day":2}\n');
    const result = await write({ filesDir: files, remote, date: "2026-12-03" });
    expect(result.changed && result.commit).toBe(git("rev-parse", BRANCH));
    expect(git("rev-list", "--count", BRANCH)).toBe("2");
    expect(git("ls-tree", "-r", "--name-only", BRANCH)).toBe("tallied.json");
    expect(git("show", `${BRANCH}:tallied.json`)).toBe('{"day":2}');
  });

  test("other branches are left alone", async () => {
    const seed = join(root, "seed");
    execFileSync("git", ["init", "--quiet", "-b", "main", seed]);
    execFileSync("git", [
      "-C",
      seed,
      "-c",
      "user.name=t",
      "-c",
      "user.email=t@example.com",
      "commit",
      "--quiet",
      "--allow-empty",
      "-m",
      "init",
    ]);
    execFileSync("git", ["-C", seed, "push", "--quiet", remote, "main"]);
    const main = git("rev-parse", "main");
    await write({ filesDir: files, remote, date: "2026-12-02" });
    expect(git("rev-parse", "main")).toBe(main);
    // An orphan: its only commit has no parent, so main's history isn't part of it.
    expect(git("rev-list", "--max-parents=0", BRANCH)).toBe(git("rev-parse", BRANCH));
  });

  test("a file:// remote is written without the token, even when one is given", async () => {
    const result = await writeBranch({
      filesDir: files,
      remote: `file://${remote}`,
      token: "t0ken",
      date: "2026-12-02",
      workRoot: work,
    });
    expect(result.changed).toBe(true);
    expect(git("ls-tree", "--name-only", BRANCH)).toContain("tallied.json");
  });

  test("a local path is refused outside tests, so the token only ever goes over https", async () => {
    await expect(
      writeBranch({ filesDir: files, remote, token: "t0ken", date: "2026-12-02", workRoot: work }),
    ).rejects.toThrow("Couldn't write the tallied branch (ls-remote: git exited 128).");
    expect(git("branch", "--list", BRANCH)).toBe("");
  });

  test("a remote it can't reach stops the run and leaves no work folder behind", async () => {
    await expect(write({ filesDir: files, remote: join(root, "missing.git"), date: "2026-12-02" })).rejects.toThrow(
      "Couldn't write the tallied branch (ls-remote: git exited 128).",
    );
    expect(await readdir(work)).toEqual([]);
  });

  test("an empty files folder is refused before anything is pushed", async () => {
    const empty = join(root, "empty");
    await mkdir(empty);
    await expect(write({ filesDir: empty, remote, date: "2026-12-02" })).rejects.toThrow("The files folder is empty");
    expect(git("branch", "--list", BRANCH)).toBe("");
  });

  test.each([".GIT", "cards/.git"])("a %s entry is refused too", async (entry) => {
    await mkdir(join(files, entry));
    await expect(write({ filesDir: files, remote, date: "2026-12-02" })).rejects.toThrow(".git entry");
    expect(git("branch", "--list", BRANCH)).toBe("");
  });

  test("a .git entry in the files folder is refused, since git would read it as config", async () => {
    await mkdir(join(files, ".git"));
    await writeFile(join(files, ".git", "config"), "[core]\n\tfsmonitor = echo\n");
    await expect(write({ filesDir: files, remote, date: "2026-12-02" })).rejects.toThrow(".git entry");
    expect(git("branch", "--list", BRANCH)).toBe("");
  });

  test("a symlink anywhere in the files folder is refused", async () => {
    await symlink("/etc/hosts", join(files, "cards", "link.svg"));
    await expect(write({ filesDir: files, remote, date: "2026-12-02" })).rejects.toThrow("symlink");
    expect(git("branch", "--list", BRANCH)).toBe("");
  });
});

describe("commandOf", () => {
  test.each([
    [["ls-remote", "--heads", "origin"], "ls-remote"],
    [["-c", "user.name=Tallied", "-c", "user.email=x@y", "commit", "--quiet"], "commit"],
    [["-c", "a=b"], "git"],
  ])("names the step of %p as %p", (args, step) => {
    expect(commandOf(args)).toBe(step);
  });
});
