import { describe, expect, test } from "bun:test";
import { accountOf } from "./github-api.ts";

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

  test("no account, GitHub's failures and an unreadable answer each say so", async () => {
    expect(await accountOf("nobody", TOKEN, github(() => new Response("", { status: 404 })).fetcher)).toEqual({
      state: "none",
    });
    expect(await accountOf("acme", TOKEN, github(() => new Response("", { status: 401 })).fetcher)).toEqual({
      state: "unknown",
      problem: "Your sign-in has ended, so GitHub wasn't asked.",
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
