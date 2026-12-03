import { describe, expect, test } from "bun:test";
import { ClientError, createClient, MAX_WAIT_MS, RETRIES, rateLimitWait } from "./client.ts";
import { fakeClient, fakeGithub } from "./fake-github.ts";

const SECRET_NAME = "acme-secret-project";
const ok = { data: { viewer: { login: "octo-cat" } } };

describe("the client", () => {
  test("sends the token in a header to api.github.com, and returns the data", async () => {
    const github = fakeGithub({ graphql: { Viewer: () => ok } });
    const answer = await fakeClient(github).graphql("query Viewer { viewer { login } }", {});
    expect(answer).toEqual({ data: ok.data, errors: [] });
    expect(github.requests).toEqual([
      { url: "https://api.github.com/graphql", auth: "Bearer test-token", operation: "Viewer", variables: {} },
    ]);
  });

  test("tries a 5xx answer again with growing waits, and gives up after its retries", async () => {
    const github = fakeGithub({
      graphql: { Viewer: () => ok },
      queue: [
        { status: 502, body: "" },
        { status: 503, body: "" },
      ],
    });
    await fakeClient(github).graphql("query Viewer { viewer { login } }", {});
    expect(github.waits).toEqual([1000, 2000]);
    const failing = fakeGithub({ queue: Array.from({ length: RETRIES + 1 }, () => ({ status: 500, body: "" })) });
    await expect(fakeClient(failing).rest("/user")).rejects.toThrow("a REST read failed: GitHub answered 500");
  });

  test("tries a network failure again, and names no URL when it gives up", async () => {
    const github = fakeGithub({ queue: Array.from({ length: RETRIES + 1 }, () => "network-error" as const) });
    const error = await fakeClient(github)
      .rest(`/repos/acme/${SECRET_NAME}`)
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ClientError);
    expect(String(error)).not.toContain(SECRET_NAME);
    expect(github.requests).toHaveLength(RETRIES + 1);
  });

  test("waits out a rate limit as long as GitHub asks", async () => {
    const github = fakeGithub({
      rest: { "/user": { login: "octo-cat" } },
      queue: [
        { status: 403, headers: { "retry-after": "30" }, body: {} },
        {
          status: 429,
          headers: {
            "x-ratelimit-remaining": "0",
            "x-ratelimit-reset": String(Date.parse("2026-12-03T12:05:00Z") / 1000),
          },
          body: {},
        },
      ],
    });
    expect(await fakeClient(github).rest("/user")).toEqual({ login: "octo-cat" });
    expect(github.waits).toEqual([30_000, 301_000]);
  });

  test("fails instead of waiting longer than the run waits", async () => {
    const github = fakeGithub({
      queue: [{ status: 403, headers: { "retry-after": String(MAX_WAIT_MS / 1000 + 1) }, body: {} }],
    });
    await expect(fakeClient(github).rest("/user")).rejects.toThrow("rate limited for longer than the run waits");
  });

  test.each([
    [404, "GitHub answered 404"],
    [401, "GitHub answered 401"],
    [202, "GitHub answered 202"],
  ])("fails on %p with the status only, never GitHub's message", async (status, message) => {
    const github = fakeGithub({ queue: [{ status, body: { message: `no such repo acme/${SECRET_NAME}` } }] });
    const error = await fakeClient(github)
      .rest("/user")
      .catch((e: unknown) => e);
    expect(String(error)).toContain(message);
    expect(String(error)).not.toContain(SECRET_NAME);
  });

  test("fails on GraphQL errors with no data by their types only", async () => {
    const github = fakeGithub({
      queue: [
        { body: { data: null, errors: [{ type: "FORBIDDEN", message: `Resource ${SECRET_NAME} not accessible` }] } },
      ],
    });
    const error = await fakeClient(github)
      .graphql("query X { x }", {})
      .catch((e: unknown) => e);
    expect(String(error)).toBe("ClientError: a GraphQL query failed: GitHub returned FORBIDDEN");
  });

  test("returns errors that come with data, keeping only their type and path", async () => {
    const github = fakeGithub({
      queue: [
        {
          body: {
            data: { nodes: [null] },
            errors: [{ type: "NOT_FOUND", path: ["nodes", 0], message: `id ${SECRET_NAME}` }],
          },
        },
      ],
    });
    const answer = await fakeClient(github).graphql("query X { x }", {});
    expect(answer).toEqual({ data: { nodes: [null] }, errors: [{ type: "NOT_FOUND", path: ["nodes", 0] }] });
  });

  test("waits and asks again when GraphQL says RATE_LIMITED", async () => {
    const github = fakeGithub({
      graphql: { Viewer: () => ok },
      queue: [{ body: { errors: [{ type: "RATE_LIMITED" }] } }],
    });
    expect((await fakeClient(github).graphql("query Viewer { viewer { login } }", {})).data).toEqual(ok.data);
    expect(github.waits).toEqual([60_000]);
  });

  test("fails on an answer that isn't JSON or is too large", async () => {
    await expect(fakeClient(fakeGithub({ queue: [{ body: "<html>" }] })).rest("/user")).rejects.toThrow("wasn't JSON");
    const huge = fakeGithub({ queue: [{ headers: { "content-length": String(64 * 1024 * 1024) }, body: {} }] });
    await expect(fakeClient(huge).rest("/user")).rejects.toThrow("too large");
  });

  test("only reads paths on api.github.com", async () => {
    const client = createClient({ token: "t", fetch: fakeGithub({}).fetch });
    await expect(client.rest("//evil.example/x")).rejects.toThrow("must start with one /");
    await expect(client.rest("user")).rejects.toThrow("must start with one /");
  });
});

describe("rateLimitWait", () => {
  const at = Date.parse("2026-12-03T12:00:00Z");
  const response = (status: number, headers: Record<string, string>) => new Response("", { status, headers });

  test.each([
    [200, {}, undefined],
    [403, {}, undefined],
    [429, {}, 60_000],
    [403, { "retry-after": "5" }, 5000],
    [403, { "x-ratelimit-remaining": "0" }, 60_000],
    [403, { "x-ratelimit-remaining": "0", "x-ratelimit-reset": String(at / 1000 + 10) }, 11_000],
    [403, { "x-ratelimit-remaining": "0", "x-ratelimit-reset": String(at / 1000 - 10) }, 1000],
    [403, { "retry-after": "soon" }, undefined],
  ])("%p with %p waits %p", (status, headers, wait) => {
    expect(rateLimitWait(response(status, headers), at)).toBe(wait);
  });
});
