import { describe, expect, test } from "bun:test";
import { checkSite, freshness, MAX_BYTES, MAX_HOURS, siteAddress } from "./freshness.ts";

const NOW = new Date("2026-12-13T14:00:00Z");
const file = (generatedAt: unknown) => JSON.stringify({ schemaVersion: "0.10.0", generatedAt });

describe("freshness", () => {
  test("a file from today's run is fresh", () => {
    expect(freshness(file("2026-12-13T06:05:00Z"), NOW)).toEqual({ ok: true, hours: 7.916666666666667 });
  });

  test("a file just inside the limit is fresh, and just past it isn't", () => {
    const at = (hours: number) => new Date(NOW.getTime() - hours * 3_600_000).toISOString();
    expect(freshness(file(at(MAX_HOURS - 0.1)), NOW).ok).toBe(true);
    const stale = freshness(file(at(MAX_HOURS + 0.1)), NOW);
    expect(stale.ok).toBe(false);
    expect(stale.ok ? "" : stale.problem).toContain(`36 hours old, more than ${MAX_HOURS}`);
    expect(stale.ok ? "" : stale.problem).toContain("may be turned off");
  });

  test("text that isn't JSON, or has no usable generatedAt, fails", () => {
    expect(freshness("<html>", NOW)).toEqual({ ok: false, problem: "tallied.json isn't JSON." });
    for (const generatedAt of [undefined, "yesterday", 12345]) {
      expect(freshness(file(generatedAt), NOW)).toEqual({
        ok: false,
        problem: "tallied.json has no readable generatedAt.",
      });
    }
    // Valid JSON that isn't an object has no generatedAt, which is what's said.
    for (const text of ["null", "[]", "7", '"x"']) {
      expect(freshness(text, NOW)).toEqual({ ok: false, problem: "tallied.json has no readable generatedAt." });
    }
  });

  test("a generatedAt in the future fails, past a little clock drift", () => {
    expect(freshness(file("2026-12-13T14:30:00Z"), NOW).ok).toBe(true);
    expect(freshness(file("2026-12-13T16:00:00Z"), NOW)).toEqual({
      ok: false,
      problem: "tallied.json's generatedAt is in the future.",
    });
  });
});

describe("siteAddress", () => {
  test("takes a plain https address of a tallied.json", () => {
    expect(siteAddress("https://octo-cat.github.io/stats/tallied.json")?.href).toBe(
      "https://octo-cat.github.io/stats/tallied.json",
    );
  });

  test("refuses anything else", () => {
    for (const value of [
      undefined,
      "",
      "http://octo-cat.github.io/stats/tallied.json",
      "https://octo-cat.github.io/stats/",
      "https://user:pass@octo-cat.github.io/stats/tallied.json",
      "https://octo-cat.github.io/stats/tallied.json?x=1",
      "https://octo-cat.github.io/stats/tallied.json#x",
      "not a url",
    ]) {
      expect(siteAddress(value)).toBeUndefined();
    }
  });
});

describe("checkSite", () => {
  const URL_ = new URL("https://octo-cat.github.io/stats/tallied.json");
  const answer = (response: Response | Error) =>
    (async () => {
      if (response instanceof Error) throw response;
      return response;
    }) as unknown as typeof fetch;

  test("a fresh file passes, read with no token, no cache and no redirects", async () => {
    let init: RequestInit | undefined;
    const fetcher = (async (_url: URL, given: RequestInit) => {
      init = given;
      return new Response(file("2026-12-13T06:05:00Z"));
    }) as unknown as typeof fetch;
    expect((await checkSite(URL_, NOW, fetcher)).ok).toBe(true);
    expect(init?.headers).toBeUndefined();
    expect(init?.cache).toBe("no-store");
    expect(init?.redirect).toBe("error");
  });

  test("an answer that isn't 2xx fails with its status", async () => {
    expect(await checkSite(URL_, NOW, answer(new Response("gone", { status: 404 })))).toEqual({
      ok: false,
      problem: "tallied.json answered 404.",
    });
  });

  test("a fetch that throws (a timeout, a refused redirect, no network) fails with its cause", async () => {
    const result = await checkSite(URL_, NOW, answer(new Error("The operation timed out")));
    expect(result).toEqual({ ok: false, problem: "tallied.json couldn't be read: The operation timed out." });
  });

  test("a file larger than the cap fails, by its length or while reading, without reading the rest", async () => {
    // A body that's otherwise fresh, so only the length can fail it.
    const big = new Response(file("2026-12-13T06:05:00Z"), { headers: { "content-length": String(MAX_BYTES + 1) } });
    const byLength = await checkSite(URL_, NOW, answer(big));
    expect(byLength.ok ? "" : byLength.problem).toContain("larger than");
    let pulled = 0;
    const endless = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulled += 1;
        controller.enqueue(new Uint8Array(1024 * 1024));
      },
    });
    const result = await checkSite(URL_, NOW, answer(new Response(endless)));
    expect(result.ok ? "" : result.problem).toContain("larger than");
    expect(pulled).toBeLessThan(MAX_BYTES / (1024 * 1024) + 3);
  });

  test("a body that breaks partway fails with its cause", async () => {
    const broken = new ReadableStream<Uint8Array>({
      pull(controller) {
        controller.error(new Error("reset"));
      },
    });
    expect(await checkSite(URL_, NOW, answer(new Response(broken)))).toEqual({
      ok: false,
      problem: "tallied.json stopped partway: reset.",
    });
  });

  test("a stale file fails as freshness says", async () => {
    const result = await checkSite(URL_, NOW, answer(new Response(file("2026-12-11T06:05:00Z"))));
    expect(result.ok ? "" : result.problem).toContain("55 hours old");
  });
});
