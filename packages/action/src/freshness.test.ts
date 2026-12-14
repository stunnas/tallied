import { describe, expect, test } from "bun:test";
import { checkOwnSite, judgeAge, MAX_HOURS } from "./freshness.ts";

const NOW = new Date("2026-12-14T14:00:00Z");
const API = "https://api.github.test";
const SITE = "https://octo-cat.github.io/stats/";
const hoursAgo = (hours: number) => new Date(NOW.getTime() - hours * 3_600_000).toISOString();

describe("judgeAge", () => {
  test("just inside the limit is fresh, and just past it isn't, saying where to look", () => {
    expect(judgeAge(hoursAgo(MAX_HOURS - 0.1), NOW).ok).toBe(true);
    const stale = judgeAge(hoursAgo(MAX_HOURS + 0.1), NOW);
    expect(stale.ok ? "" : stale.problem).toContain(`36 hours old, more than ${MAX_HOURS}`);
    expect(stale.ok ? "" : stale.problem).toContain("Actions tab");
  });

  test("no usable time, or one in the future past an hour's drift, fails", () => {
    for (const value of [undefined, 7, "yesterday"])
      expect(judgeAge(value, NOW)).toEqual({ ok: false, problem: "tallied.json has no readable generatedAt." });
    expect(judgeAge(hoursAgo(-0.5), NOW).ok).toBe(true);
    expect(judgeAge(hoursAgo(-2), NOW)).toEqual({ ok: false, problem: "tallied.json's generatedAt is in the future." });
  });
});

/** A site whose Pages API and tallied.json answer as given, recording each address asked for. */
function site(pages: Response | "throw", file: () => Response, asked: string[] = []): typeof fetch {
  return (async (input: string | URL | Request) => {
    const url = String(input);
    asked.push(url);
    if (url === `${API}/repos/octo-cat/stats/pages`) {
      if (pages === "throw") throw new TypeError("fetch failed");
      return pages;
    }
    if (url.startsWith(`${SITE}tallied.json`)) return file();
    throw new TypeError("fetch failed");
  }) as typeof fetch;
}

// A stand-in the data-file reader refuses (no real schema); a fresh or stale real file is tested through main.test.ts.
const dataFile = (generatedAt: string) => Response.json({ schemaVersion: "0.0.0", generatedAt });
const input = (fetcher: typeof fetch) => ({
  apiUrl: API,
  repository: "octo-cat/stats",
  token: "ghs_test",
  fetch: fetcher,
});

describe("checkOwnSite", () => {
  test("no Pages site, or no tallied.json yet, fails and says the first run publishes it", async () => {
    const noPages = await checkOwnSite(
      input(site(new Response("", { status: 404 }), () => dataFile(hoursAgo(1)))),
      NOW,
    );
    expect(noPages).toEqual({
      ok: false,
      problem: "Nothing to check: this repo has no Pages site yet. The first run of the Tallied workflow publishes it.",
    });
    const noFile = await checkOwnSite(
      input(site(Response.json({ html_url: SITE }), () => new Response("", { status: 404 }))),
      NOW,
    );
    expect(noFile.ok ? "" : noFile.problem).toStartWith("Nothing to check: the site has no tallied.json yet.");
  });

  test("a Pages API error, a network failure or a file the reader refuses fails, naming the cause", async () => {
    const cases: [typeof fetch, string][] = [
      [site(new Response("", { status: 502 }), () => dataFile(hoursAgo(1))), "the Pages API answered 502"],
      [site("throw", () => dataFile(hoursAgo(1))), "the Pages API request failed (TypeError)"],
      [site(Response.json({ html_url: SITE }), () => dataFile(hoursAgo(1))), "doesn't pass the data-file reader"],
    ];
    for (const [fetcher, cause] of cases) {
      const result = await checkOwnSite(input(fetcher), NOW);
      expect(result.ok ? "" : result.problem).toStartWith("The site couldn't be read:");
      expect(result.ok ? "" : result.problem).toContain(cause);
    }
  });

  test("sends the token to the Pages API only, never to the site", async () => {
    const asked: string[] = [];
    const seen: (string | null)[] = [];
    const fetcher = (async (url: string | URL | Request, init?: RequestInit) => {
      seen.push(new Headers(init?.headers).get("authorization"));
      return site(Response.json({ html_url: SITE }), () => dataFile(hoursAgo(1)), asked)(url, init);
    }) as typeof fetch;
    await checkOwnSite(input(fetcher), NOW);
    expect(asked).toHaveLength(2);
    expect(seen).toEqual(["Bearer ghs_test", null]);
  });
});
