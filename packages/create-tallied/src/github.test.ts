import { describe, expect, test } from "bun:test";
import { field, ghApi, parseIncluded, type Ran, reason } from "./github.ts";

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

  test("a gh that prints no HTTP answer is an error naming the request, not its output", async () => {
    const api = ghApi(async () => ({ code: 4, stdout: "", stderr: "token secret_xyz invalid" }));
    const error = await api("GET", "user").catch((e: unknown) => e as Error);
    expect(error).toBeInstanceOf(Error);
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
