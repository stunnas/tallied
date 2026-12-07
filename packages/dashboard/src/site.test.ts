import { describe, expect, test } from "bun:test";
import { load } from "./load.ts";
import { cardUrl, dataUrl, runsUrl, siteOf } from "./site.ts";

describe("siteOf", () => {
  test("a project site: the owner from the host, the repo from the first path part", () => {
    expect(siteOf(new URL("https://octo-cat.github.io/stats/dashboard/"))).toEqual({
      owner: "octo-cat",
      repo: "stats",
    });
  });

  test("a user site serves the dashboard at /dashboard/", () => {
    expect(siteOf(new URL("https://octo-cat.github.io/dashboard/"))).toEqual({
      owner: "octo-cat",
      repo: "octo-cat.github.io",
    });
  });

  test("a custom domain: both unknown, never guessed", () => {
    expect(siteOf(new URL("https://stats.example.com/dashboard/"))).toEqual({ owner: undefined, repo: undefined });
    expect(runsUrl({ owner: undefined, repo: undefined })).toBeUndefined();
  });
});

describe("addresses", () => {
  const page = new URL("https://octo-cat.github.io/stats/dashboard/");
  test("the data file and cards are one folder up, wherever the site is", () => {
    expect(dataUrl(page).href).toBe("https://octo-cat.github.io/stats/tallied.json");
    expect(cardUrl(page, "rhythm").href).toBe("https://octo-cat.github.io/stats/cards/rhythm.svg");
    expect(cardUrl(page, "rhythm", "narrow").href).toBe("https://octo-cat.github.io/stats/cards/rhythm-narrow.svg");
  });

  test("the runs link is the repo's Actions page", () => {
    expect(runsUrl({ owner: "octo-cat", repo: "stats" })).toBe("https://github.com/octo-cat/stats/actions");
  });
});

describe("load", () => {
  const url = new URL("https://octo-cat.github.io/stats/tallied.json");
  const answer = (status: number, body = "") => (async () => new Response(body, { status })) as unknown as typeof fetch;

  test("no file yet: says it appears after the first approved run", async () => {
    expect(await load(url, answer(404))).toEqual({
      ok: false,
      problem: "No tallied.json here yet.",
      hint: "It appears after your first run finishes and you approve it. The runs page shows where it stands.",
    });
  });

  test("another error or no connection: says so, with what to do", async () => {
    expect(await load(url, answer(500))).toMatchObject({ ok: false, problem: "The data file didn't load (HTTP 500)." });
    const offline = (async () => {
      throw new TypeError("offline");
    }) as unknown as typeof fetch;
    expect(await load(url, offline)).toMatchObject({ ok: false, problem: "The data file couldn't be reached." });
  });
});
