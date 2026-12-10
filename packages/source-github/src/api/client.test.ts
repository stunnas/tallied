import { describe, expect, test } from "bun:test";
import { ClientError, createClient, MAX_WAIT_MS, RATE_LIMIT_WAITS, RETRIES, rateLimitWait } from "./client.ts";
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

  test("tries again when GitHub answers 200 with something that isn't JSON, and goes on once it is", async () => {
    const github = fakeGithub({ queue: [{ body: "<html>unicorn</html>" }], rest: { "/user": { login: "octo-cat" } } });
    expect(await fakeClient(github).rest("/user")).toEqual({ login: "octo-cat" });
    expect(github.requests.length).toBe(2);
    expect(github.waits).toEqual([1000]);
  });

  test("fails, naming no URL or body, when every answer isn't JSON; and on an answer too large", async () => {
    const pages = Array.from({ length: RETRIES + 1 }, () => ({ body: "<html>acme/secret-app</html>" }));
    const github = fakeGithub({ queue: pages });
    const error = await fakeClient(github)
      .rest("/repos/acme/secret-app")
      .catch((e: unknown) => e);
    expect(String(error)).toBe(`ClientError: a REST read failed: GitHub's answer wasn't JSON ${RETRIES + 1} times`);
    expect(github.requests.length).toBe(RETRIES + 1);
    expect(github.waits).toEqual([1000, 2000, 4000]);
    const huge = fakeGithub({ queue: [{ headers: { "content-length": String(64 * 1024 * 1024) }, body: {} }] });
    await expect(fakeClient(huge).rest("/user")).rejects.toThrow("too large");
  });

  test("only reads paths on api.github.com", async () => {
    const client = createClient({ token: "t", fetch: fakeGithub({}).fetch });
    await expect(client.rest("//evil.example/x")).rejects.toThrow("must start with one /");
    await expect(client.rest("user")).rejects.toThrow("must start with one /");
  });
});

describe("the client's limits", () => {
  test("fails once a rate limit outlasts its waits, without using up the other retries", async () => {
    const limited = { status: 429, headers: { "retry-after": "1" }, body: {} };
    const github = fakeGithub({ queue: Array.from({ length: RATE_LIMIT_WAITS + 1 }, () => limited) });
    await expect(fakeClient(github).rest("/user")).rejects.toThrow(
      "a REST read failed: still rate limited after waiting",
    );
    expect(github.waits).toEqual(Array.from({ length: RATE_LIMIT_WAITS }, () => 1000));
  });

  test("fails with the type once GraphQL stays RATE_LIMITED, after waiting one, two and three minutes", async () => {
    const github = fakeGithub({
      queue: Array.from({ length: RETRIES + 1 }, () => ({ body: { errors: [{ type: "RATE_LIMITED" }] } })),
    });
    await expect(fakeClient(github).graphql("query X { x }", {})).rejects.toThrow(
      "a GraphQL query failed: GitHub returned RATE_LIMITED",
    );
    expect(github.waits).toEqual([60_000, 120_000, 180_000]);
  });

  test("stops reading an answer that passes the size limit without saying its size", async () => {
    const body = new ReadableStream({
      start(controller) {
        for (let i = 0; i < 10; i++) controller.enqueue(new TextEncoder().encode("x".repeat(100)));
        controller.close();
      },
    });
    const client = createClient({
      token: "t",
      fetch: (async () => new Response(body)) as unknown as typeof fetch,
      maxResponseBytes: 500,
      sleep: async () => {},
    });
    await expect(client.rest("/user")).rejects.toThrow("a REST read failed: GitHub's answer was too large");
  });

  test("tries again when an answer is cut off while it's read, and names no URL when it gives up", async () => {
    let calls = 0;
    const cutOff = (async () => {
      calls++;
      const body = new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode("{"));
          controller.error(new Error("socket closed reading https://api.github.com/user/2002"));
        },
      });
      return new Response(body);
    }) as unknown as typeof fetch;
    const waits: number[] = [];
    const client = createClient({ token: "t", fetch: cutOff, sleep: async (ms) => void waits.push(ms) });
    const error = await client.rest("/user/2002").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ClientError);
    expect(String(error)).toBe(`ClientError: a REST read failed: GitHub's answer was cut off ${RETRIES + 1} times`);
    expect(calls).toBe(RETRIES + 1);
    expect(waits).toEqual([1000, 2000, 4000]);
  });

  test("counts rate-limit waits apart from retries, so both run out on their own", async () => {
    const serverError = { status: 502, body: "" };
    const limited = { status: 429, headers: { "retry-after": "2" }, body: {} };
    const queue = [
      ...Array.from({ length: RETRIES }, () => serverError),
      ...Array.from({ length: RATE_LIMIT_WAITS }, () => limited),
    ];
    const github = fakeGithub({ rest: { "/user": { login: "octo-cat" } }, queue });
    expect(await fakeClient(github).rest("/user")).toEqual({ login: "octo-cat" });
    expect(github.waits).toEqual([1000, 2000, 4000, ...Array.from({ length: RATE_LIMIT_WAITS }, () => 2000)]);
  });

  test("treats a bare 403 as a refusal, not a rate limit", async () => {
    const github = fakeGithub({ queue: [{ status: 403, body: { message: "Resource not accessible" } }] });
    await expect(fakeClient(github).rest("/user")).rejects.toThrow("GitHub answered 403");
    expect(github.waits).toEqual([]);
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
