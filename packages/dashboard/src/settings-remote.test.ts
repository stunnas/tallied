import { describe, expect, test } from "bun:test";
import { MAX_CONFIG_BYTES } from "@tallied/core/read-config";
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
    const gh = github(() => new Response("schemaVersion: 0.10.0\n"));
    expect(await remoteConfig(SITE, TOKEN, gh.fetcher)).toEqual({ ok: true, text: "schemaVersion: 0.10.0\n" });
    expect(gh.asked[0]?.url).toBe("https://api.github.com/repos/octo-cat/stats/contents/tallied.yml");
    const headers = gh.asked[0]?.init?.headers as Record<string, string>;
    expect(headers.authorization).toBe(`Bearer ${TOKEN}`);
    expect(headers.accept).toBe("application/vnd.github.raw+json");
  });

  test("on an address that isn't github.io, asks nothing and says why", async () => {
    const gh = github(() => new Response(""));
    const result = await remoteConfig({ owner: undefined, repo: undefined }, TOKEN, gh.fetcher);
    expect(result).toEqual({
      ok: false,
      problem: "The dashboard reaches tallied.yml only on a github.io address, where it knows the repo.",
      signedOut: false,
    });
    expect(gh.asked).toEqual([]);
  });

  test("a refused token signs the page out; each other failure says what to do, and keeps the sign-in", async () => {
    const NOT_GIVEN =
      "GitHub didn't give tallied.yml to this sign-in: check the sign-in App is installed on this repo, or try again later.";
    // Spelled out, so the test checks the words the reader sees.
    const TOO_LARGE_TEXT = "tallied.yml is larger than Settings reads.";
    const big = "x".repeat(MAX_CONFIG_BYTES + 1);
    // A body that fails if read: only a check made before reading can answer TOO_LARGE for it.
    const failsIfRead = () =>
      new ReadableStream({
        start(controller) {
          controller.error(new Error("read"));
        },
      });
    const cases: [string, () => Response | Promise<Response>, string, boolean][] = [
      ["401", () => new Response("", { status: 401 }), "Your sign-in has ended. Sign in again to edit Settings.", true],
      ["403", () => new Response("", { status: 403 }), NOT_GIVEN, false],
      ["404", () => new Response("", { status: 404 }), NOT_GIVEN, false],
      [
        "502",
        () => new Response("", { status: 502 }),
        "GitHub answered 502 to reading tallied.yml. Try again in a minute.",
        false,
      ],
      [
        "offline",
        () => Promise.reject(new Error("offline")),
        "GitHub couldn't be reached. Check your connection, then try again.",
        false,
      ],
      // Said to be too large: not read at all.
      [
        "content-length",
        () => new Response(failsIfRead(), { headers: { "content-length": String(MAX_CONFIG_BYTES + 1) } }),
        TOO_LARGE_TEXT,
        false,
      ],
      // Fewer characters than the limit, but more bytes: the limit counts bytes, as the run's does.
      ["bytes", () => new Response("é".repeat(MAX_CONFIG_BYTES / 2 + 1)), TOO_LARGE_TEXT, false],
      // Not said, but too large once read.
      ["no length", () => new Response(new Blob([big]).stream()), TOO_LARGE_TEXT, false],
      [
        "cut off",
        () =>
          new Response(
            new ReadableStream({
              start(controller) {
                controller.enqueue(new TextEncoder().encode("schemaVersion"));
                controller.error(new Error("cut off"));
              },
            }),
          ),
        "GitHub's answer stopped partway. Try again.",
        false,
      ],
    ];
    for (const [name, answer, problem, signedOut] of cases) {
      const result = await remoteConfig(SITE, TOKEN, github(answer).fetcher);
      expect([name, result]).toEqual([name, { ok: false, problem, signedOut }]);
    }
  });

  test("reads a file of exactly the run's limit", async () => {
    const text = "#".repeat(MAX_CONFIG_BYTES);
    expect(await remoteConfig(SITE, TOKEN, github(() => new Response(text)).fetcher)).toEqual({ ok: true, text });
  });
});
