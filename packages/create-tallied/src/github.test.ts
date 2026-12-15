import { describe, expect, test } from "bun:test";
import { mkdtemp, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { field, ghApi, NOT_STARTED, NoAnswer, parseIncluded, type Ran, reason, run, TIMED_OUT } from "./github.ts";

describe("parseIncluded", () => {
  test("reads the status, the headers in lowercase and the JSON body", () => {
    const answer = parseIncluded(
      'HTTP/2.0 201 Created\r\nX-OAuth-Scopes: repo, workflow\r\nContent-Type: application/json\r\n\r\n{"id":7}',
    );
    expect(answer?.status).toBe(201);
    expect(answer?.headers.get("x-oauth-scopes")).toBe("repo, workflow");
    expect(answer?.body).toEqual({ id: 7 });
  });

  test("an empty or non-JSON body is undefined; no status line is no answer", () => {
    expect(parseIncluded("HTTP/2.0 204 No Content\n\n")?.body).toBeUndefined();
    expect(parseIncluded("HTTP/1.1 502 Bad Gateway\n\n<html>")?.body).toBeUndefined();
    expect(parseIncluded("gh: command not found")).toBeUndefined();
  });
});

describe("ghApi", () => {
  test("runs gh api with the method, -i and the path as arguments, and the body as JSON on stdin", async () => {
    const calls: { program: string; args: readonly string[]; input: string | undefined }[] = [];
    const runner = async (program: string, args: readonly string[], input?: string): Promise<Ran> => {
      calls.push({ program, args, input });
      return { code: 0, stdout: "HTTP/2.0 201 Created\n\n{}", stderr: "" };
    };
    const api = ghApi(runner);
    await api("POST", "user/repos", { name: "stats" });
    await api("GET", "user");
    expect(calls[0]).toEqual({
      program: "gh",
      args: ["api", "--method", "POST", "-i", "-H", "X-GitHub-Api-Version: 2022-11-28", "user/repos", "--input", "-"],
      input: '{"name":"stats"}',
    });
    expect(calls[1]?.args).not.toContain("--input");
    expect(calls[1]?.input).toBeUndefined();
  });

  test("an error status gh exits 1 on is still an answer, read from what -i printed", async () => {
    const api = ghApi(async () => ({
      code: 1,
      stdout: 'HTTP/2.0 404 Not Found\r\nContent-Type: application/json\r\n\r\n{"message":"Not Found"}',
      stderr: "gh: Not Found (HTTP 404)",
    }));
    const answer = await api("GET", "repos/octo-cat/stats");
    expect(answer.status).toBe(404);
    expect(answer.body).toEqual({ message: "Not Found" });
  });

  test("a gh that prints no HTTP answer is a NoAnswer with its exit code, naming the request, not its output", async () => {
    const api = ghApi(async () => ({ code: 4, stdout: "", stderr: "token secret_xyz invalid" }));
    const error = await api("GET", "user").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(NoAnswer);
    expect((error as NoAnswer).exitCode).toBe(4);
    expect((error as Error).message).toBe("gh api GET user gave no HTTP answer (exit 4).");
  });
});

describe("field and reason", () => {
  test("read a JSON field, and name an error by its status and GitHub's message", () => {
    expect(field({ a: 1 }, "a")).toBe(1);
    expect(field(null, "a")).toBeUndefined();
    expect(reason({ status: 422, headers: new Map(), body: { message: "name already exists" } })).toBe(
      "422 name already exists",
    );
    expect(reason({ status: 500, headers: new Map(), body: undefined })).toBe("500");
  });
});

describe("run", () => {
  test("a program that isn't there gives NOT_STARTED, even with input to write", async () => {
    expect((await run("tallied-no-such-program", ["x"], "some input")).code).toBe(NOT_STARTED);
  });

  test("passes each argument as it is, with no shell, and the input on stdin", async () => {
    const script = "process.stdout.write(process.argv[1] + '|'); process.stdin.pipe(process.stdout)";
    const ran = await run(process.execPath, ["-e", script, "a b;$(echo no)"], "in");
    expect(ran).toEqual({ code: 0, stdout: "a b;$(echo no)|in", stderr: "" });
  });

  test("runs in the folder and with only the environment it's given", async () => {
    const dir = await realpath(await mkdtemp(join(tmpdir(), "tallied-run-")));
    try {
      const script = "process.stdout.write(process.cwd() + '|' + process.env.X + '|' + process.env.GH_TOKEN)";
      const ran = await run(process.execPath, ["-e", script], undefined, undefined, {
        cwd: dir,
        env: { PATH: process.env.PATH, X: "y" },
      });
      expect(ran.stdout).toBe(`${dir}|y|undefined`);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  test("a program that exits before reading its input settles, without an unhandled pipe error", async () => {
    const ran = await run(process.execPath, ["-e", "process.exit(3)"], "x".repeat(1_000_000));
    expect(ran.code).toBe(3);
  });

  test("a program killed by another signal is a plain failure, not a timeout", async () => {
    const ran = await run(process.execPath, ["-e", "process.kill(process.pid, 'SIGKILL')"]);
    expect(ran.code).toBe(1);
  });

  test("stops a program that runs past the time limit, giving TIMED_OUT", async () => {
    const ran = await run(process.execPath, ["-e", "setTimeout(() => {}, 10000)"], undefined, 200);
    expect(ran.code).toBe(TIMED_OUT);
  });
});
