import { describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { chmod, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { GitError, gitOptions, gitRunner } from "./runner.ts";

async function withHome(run: (home: string) => Promise<void>): Promise<void> {
  const home = await mkdtemp(join(tmpdir(), "tallied-runner-"));
  try {
    await run(home);
  } finally {
    await rm(home, { recursive: true, force: true });
  }
}

describe("gitOptions", () => {
  test.each([
    ["a token", true, false],
    ["no token", false, false],
    ["a token, even asked for local", true, true],
  ])("with %s, git may use https alone, and never runs hooks", (_, withToken, local) => {
    const options = gitOptions(withToken, local);
    expect(options).toContain("protocol.allow=never");
    expect(options).toContain("protocol.https.allow=always");
    expect(options).not.toContain("protocol.file.allow=always");
    expect(options).toContain("core.hooksPath=/dev/null");
    expect(options.some((option) => option.startsWith("credential.https://github.com.helper="))).toBe(withToken);
  });

  test("with a token, replaces any helper set before them, and answers github.com with TALLIED_GIT_TOKEN only", () => {
    const fill = (host: string) =>
      execFileSync(
        "git",
        [
          "-c",
          "credential.helper=!f() { echo username=someone; echo password=wrong; }; f",
          ...gitOptions(true, false),
          "credential",
          "fill",
        ],
        {
          input: `protocol=https\nhost=${host}\n\n`,
          encoding: "utf8",
          env: {
            PATH: process.env.PATH,
            GIT_CONFIG_NOSYSTEM: "1",
            GIT_CONFIG_GLOBAL: "/dev/null",
            GIT_TERMINAL_PROMPT: "0",
            TALLIED_GIT_TOKEN: "t0ken",
          },
        },
      );
    const answer = fill("github.com");
    expect(answer).toContain("username=x-access-token\n");
    expect(answer).toContain("password=t0ken\n");
    expect(answer).not.toContain("wrong");
    expect(() => fill("example.com")).toThrow();
  });

  test("a test's own local read may also use file, and gets no credential helper", () => {
    const options = gitOptions(false, true);
    expect(options).toContain("protocol.file.allow=always");
    expect(options.some((option) => option.startsWith("credential"))).toBe(false);
  });
});

describe("gitRunner", () => {
  test("runs git in its folder and gives its output", async () => {
    await withHome(async (home) => {
      const git = gitRunner({ home });
      await git(home, ["init", "--quiet"]);
      expect((await git(home, ["rev-parse", "--is-inside-work-tree"])).trim()).toBe("true");
    });
  });

  test("reports an exit code, never git's own message", async () => {
    await withHome(async (home) => {
      const error = await gitRunner({ home })(home, ["rev-parse", "acme-secret-ref"]).catch((e: unknown) => e);
      expect(error).toBeInstanceOf(GitError);
      expect(String((error as Error).message)).toBe("git exited 128");
    });
  });

  test("shuts out the machine's git config, and gives git no token unless asked", async () => {
    await withHome(async (home) => {
      const git = gitRunner({ home });
      await git(home, ["init", "--quiet"]);
      // The global config is an empty file, so it lists nothing even on a machine that has one.
      expect((await git(home, ["config", "--global", "--list"]).catch(() => "")).trim()).toBe("");
      expect((await git(home, ["config", "--get", "protocol.allow"])).trim()).toBe("never");
      expect(await git(home, ["config", "--get-regexp", "credential"]).catch(() => "")).toBe("");
    });
  });

  // A shell stands in for a slow git, so this one doesn't run on Windows.
  test.skipIf(process.platform === "win32")(
    "kills a command past its time limit, with the processes it started",
    async () => {
      await withHome(async (home) => {
        const git = gitRunner({ home, timeoutMs: 300 });
        // git runs an alias as a shell command, which starts a child that would outlive a plain kill.
        const started = Date.now();
        const error = await git(home, ["-c", "alias.wait=!sleep 30 & sleep 30", "wait"]).catch((e: unknown) => e);
        expect(error).toBeInstanceOf(GitError);
        expect(String((error as Error).message)).toBe("git didn't finish in time");
        expect(Date.now() - started).toBeLessThan(10_000);
      });
    },
  );

  test("stops a command whose output passes its limit", async () => {
    await withHome(async (home) => {
      const git = gitRunner({ home, maxOutputBytes: 10 });
      await git(home, ["init", "--quiet"]).catch(() => undefined);
      const error = await git(home, ["help", "-a"]).catch((e: unknown) => e);
      expect(String((error as Error).message)).toBe("its output was too large");
    });
  });

  /** Runs `body` with PATH pointing first at a folder holding `git`, as the given shell script (or no git at all). */
  async function withFakeGit(script: string | undefined, body: (home: string) => Promise<void>) {
    await withHome(async (home) => {
      const bin = join(home, "bin");
      await rm(bin, { recursive: true, force: true });
      await Bun.write(join(bin, ".keep"), "");
      if (script !== undefined) {
        await writeFile(join(bin, "git"), `#!/bin/sh\n${script}\n`);
        await chmod(join(bin, "git"), 0o755);
      }
      const path = process.env.PATH;
      process.env.PATH = script === undefined ? bin : `${bin}${delimiter}${path}`;
      try {
        await body(home);
      } finally {
        if (path === undefined) delete process.env.PATH;
        else process.env.PATH = path;
      }
    });
  }

  test.skipIf(process.platform === "win32")("reports a git it can't start by its error code", async () => {
    await withFakeGit(undefined, async (home) => {
      const error = await gitRunner({ home })(home, ["status"]).catch((e: unknown) => e);
      expect(String((error as Error).message)).toBe("couldn't run git (ENOENT)");
    });
  });

  test.skipIf(process.platform === "win32")("reports a git stopped by a signal", async () => {
    await withFakeGit("kill -TERM $$", async (home) => {
      const error = await gitRunner({ home })(home, ["status"]).catch((e: unknown) => e);
      expect(String((error as Error).message)).toBe("git was stopped (SIGTERM)");
    });
  });
});
