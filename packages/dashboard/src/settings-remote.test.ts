import { describe, expect, test } from "bun:test";
import { remoteConfig } from "./settings-remote.ts";

const SITE = { owner: "octo-cat", repo: "stats" };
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

describe("reading tallied.yml from GitHub", () => {
  test("asks api.github.com for this repo's tallied.yml with the token, and returns its text", async () => {
    const gh = github(() => new Response("schemaVersion: 0.9.0\n"));
    expect(await remoteConfig(SITE, TOKEN, gh.fetcher)).toEqual({ ok: true, text: "schemaVersion: 0.9.0\n" });
    expect(gh.asked[0]?.url).toBe("https://api.github.com/repos/octo-cat/stats/contents/tallied.yml");
    const headers = gh.asked[0]?.init?.headers as Record<string, string>;
    expect(headers.authorization).toBe(`Bearer ${TOKEN}`);
    expect(headers.accept).toBe("application/vnd.github.raw+json");
  });

  test("on an address that isn't github.io, asks nothing and says why", async () => {
    const gh = github(() => new Response(""));
    const result = await remoteConfig({ owner: undefined, repo: undefined }, TOKEN, gh.fetcher);
    expect(result.ok).toBe(false);
    expect(gh.asked).toEqual([]);
  });

  test("a refused token signs the page out; other failures say what to do and keep the sign-in", async () => {
    const cases: [() => Response | Promise<Response>, boolean][] = [
      [() => new Response("", { status: 401 }), true],
      [() => new Response("", { status: 404 }), false],
      [() => new Response("", { status: 403 }), false],
      [() => new Response("", { status: 502 }), false],
      [() => Promise.reject(new Error("offline")), false],
      [() => new Response("x".repeat(300 * 1024)), false],
    ];
    for (const [answer, signedOut] of cases) {
      const result = await remoteConfig(SITE, TOKEN, github(answer).fetcher);
      expect(result.ok ? undefined : result.signedOut).toBe(signedOut);
      expect(result.ok ? "" : result.problem).not.toContain(TOKEN);
    }
  });
});
