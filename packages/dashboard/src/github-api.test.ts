import { describe, expect, test } from "bun:test";
import { accountOf, repoOf } from "./github-api.ts";

const TOKEN = `ghu_${"Test".repeat(8)}`;

/** A GitHub that answers as told, recording what it was asked. */
function github(answer: () => Response | Promise<Response>) {
  const asked: { url: string; init: RequestInit | undefined }[] = [];
  const fetcher = (async (url: string, init?: RequestInit) => {
    asked.push({ url, init });
    return answer();
  }) as unknown as typeof fetch;
  return { asked, fetcher };
}

describe("accountOf", () => {
  test("asks api.github.com about the login, with the token, and reads only its type", async () => {
    const gh = github(() => Response.json({ login: "acme", type: "Organization", name: "Acme" }));
    expect(await accountOf("acme", TOKEN, gh.fetcher)).toEqual({ state: "found", kind: "organization" });
    expect(gh.asked.map((call) => call.url)).toEqual(["https://api.github.com/users/acme"]);
    const headers = gh.asked[0]?.init?.headers as Record<string, string>;
    expect(headers.authorization).toBe(`Bearer ${TOKEN}`);
    expect(gh.asked[0]?.init?.redirect).toBe("error");
    const user = github(() => Response.json({ type: "User" }));
    expect(await accountOf("ann", TOKEN, user.fetcher)).toEqual({ state: "found", kind: "user" });
  });

  test("a login not in GitHub's form isn't asked about", async () => {
    const gh = github(() => Response.json({ type: "User" }));
    expect(await accountOf("../repos/x", TOKEN, gh.fetcher)).toEqual({ state: "none" });
    expect(gh.asked).toEqual([]);
  });

  test("a lookup that stalls, before its answer or partway through its body, ends as one GitHub couldn't give", async () => {
    const unreached = { state: "unknown", problem: "GitHub couldn't be reached to check it." } as const;
    const stalls = ((_url: string, init?: RequestInit) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
      })) as unknown as typeof fetch;
    expect(await accountOf("acme", TOKEN, stalls, 20)).toEqual(unreached);
    const bodyStalls = ((_url: string, init?: RequestInit) => {
      const body = new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode('{"type":'));
          init?.signal?.addEventListener("abort", () => controller.error(new DOMException("Aborted", "AbortError")));
        },
      });
      return Promise.resolve(new Response(body));
    }) as unknown as typeof fetch;
    expect(await accountOf("acme", TOKEN, bodyStalls, 20)).toEqual(unreached);
    // A prompt answer isn't cut off by the timer afterwards.
    let signal: AbortSignal | undefined;
    const prompt = ((_url: string, init?: RequestInit) => {
      signal = init?.signal ?? undefined;
      return Promise.resolve(Response.json({ type: "User" }));
    }) as unknown as typeof fetch;
    expect(await accountOf("ann", TOKEN, prompt, 20)).toEqual({ state: "found", kind: "user" });
    await new Promise((resolve) => setTimeout(resolve, 40));
    expect(signal?.aborted).toBe(false);
  });

  test("no account, GitHub's failures and an unreadable answer each say so", async () => {
    expect(await accountOf("nobody", TOKEN, github(() => new Response("", { status: 404 })).fetcher)).toEqual({
      state: "none",
    });
    expect(await accountOf("acme", TOKEN, github(() => new Response("", { status: 401 })).fetcher)).toEqual({
      state: "unknown",
      problem: "Your sign-in has ended, so GitHub wouldn't say.",
    });
    expect(await accountOf("acme", TOKEN, github(() => new Response("", { status: 403 })).fetcher)).toEqual({
      state: "unknown",
      problem: "GitHub answered 403 when asked about it.",
    });
    const offline = (async () => {
      throw new TypeError("offline");
    }) as unknown as typeof fetch;
    expect(await accountOf("acme", TOKEN, offline)).toEqual({
      state: "unknown",
      problem: "GitHub couldn't be reached to check it.",
    });
    for (const body of ["not json", JSON.stringify({ type: "Bot" })])
      expect(await accountOf("acme", TOKEN, github(() => new Response(body)).fetcher)).toEqual({
        state: "unknown",
        problem: "GitHub's answer about it wasn't readable.",
      });
  });
});

describe("repoOf", () => {
  test("asks api.github.com about the repo, with the token, and reads only whether it's private", async () => {
    const gh = github(() => Response.json({ full_name: "acme/kit", private: false, description: "x" }));
    expect(await repoOf("acme/kit", TOKEN, gh.fetcher)).toEqual({ state: "public" });
    expect(gh.asked.map((call) => call.url)).toEqual(["https://api.github.com/repos/acme/kit"]);
    const headers = gh.asked[0]?.init?.headers as Record<string, string>;
    expect(headers.authorization).toBe(`Bearer ${TOKEN}`);
    const secret = github(() => Response.json({ private: true }));
    expect(await repoOf("acme/secret", TOKEN, secret.fetcher)).toEqual({ state: "private" });
  });

  test("a name not in GitHub's form isn't asked about", async () => {
    const gh = github(() => Response.json({ private: false }));
    expect(await repoOf("../users/x", TOKEN, gh.fetcher)).toEqual({ state: "none" });
    expect(await repoOf("acme/..", TOKEN, gh.fetcher)).toEqual({ state: "none" });
    expect(gh.asked).toEqual([]);
  });

  test("not found means not found or not public; an ended sign-in, another answer or no answer, unknown", async () => {
    expect(await repoOf("acme/kit", TOKEN, github(() => new Response("", { status: 404 })).fetcher)).toEqual({
      state: "none",
    });
    expect((await repoOf("acme/kit", TOKEN, github(() => new Response("", { status: 401 })).fetcher)).state).toBe(
      "unknown",
    );
    expect(await repoOf("acme/kit", TOKEN, github(() => new Response("", { status: 503 })).fetcher)).toEqual({
      state: "unknown",
      problem: "GitHub answered 503 when asked about it.",
    });
    expect((await repoOf("acme/kit", TOKEN, github(() => new Response("not json")).fetcher)).state).toBe("unknown");
    const failing = (async () => {
      throw new TypeError("offline");
    }) as unknown as typeof fetch;
    expect(await repoOf("acme/kit", TOKEN, failing)).toEqual({
      state: "unknown",
      problem: "GitHub couldn't be reached to check it.",
    });
  });

  test("an answer without a private field isn't readable, and an ended sign-in says so", async () => {
    expect(await repoOf("acme/kit", TOKEN, github(() => Response.json({ name: "kit" })).fetcher)).toEqual({
      state: "unknown",
      problem: "GitHub's answer about it wasn't readable.",
    });
    expect(await repoOf("acme/kit", TOKEN, github(() => new Response("", { status: 401 })).fetcher)).toEqual({
      state: "unknown",
      problem: "Your sign-in has ended, so GitHub wouldn't say.",
    });
  });

  test("an answer that stalls ends as one GitHub couldn't give", async () => {
    const stalled = ((_: string, init?: RequestInit) =>
      new Promise((_resolve, reject) =>
        init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError"))),
      )) as unknown as typeof fetch;
    expect((await repoOf("acme/kit", TOKEN, stalled, 10)).state).toBe("unknown");
  });
});
