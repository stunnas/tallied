import { describe, expect, test } from "bun:test";
import { cardUrl, dataUrl, published, runsUrl, siteOf, snippetUrl, trophyUrl } from "./site.ts";

describe("siteOf", () => {
  test("a project site: the owner from the host, the repo from the part before dashboard/", () => {
    for (const path of ["/stats/dashboard/", "/stats/dashboard/index.html"]) {
      expect(siteOf(new URL(`https://octo-cat.github.io${path}`))).toEqual({ owner: "octo-cat", repo: "stats" });
    }
  });

  test("a project repo named dashboard is still a project site", () => {
    expect(siteOf(new URL("https://octo-cat.github.io/dashboard/dashboard/"))).toEqual({
      owner: "octo-cat",
      repo: "dashboard",
    });
  });

  test("a user site serves the dashboard at /dashboard/", () => {
    for (const path of ["/dashboard/", "/dashboard/index.html", "/"]) {
      expect(siteOf(new URL(`https://octo-cat.github.io${path}`))).toEqual({
        owner: "octo-cat",
        repo: "octo-cat.github.io",
      });
    }
  });

  test("a custom domain: both unknown, never guessed", () => {
    expect(siteOf(new URL("https://stats.example.com/dashboard/"))).toEqual({ owner: undefined, repo: undefined });
    expect(runsUrl({ owner: undefined, repo: undefined })).toBeUndefined();
  });
});

describe("addresses", () => {
  const page = new URL("https://octo-cat.github.io/stats/dashboard/");
  test("the data file, cards and snippet are one folder up, wherever the site is", () => {
    expect(dataUrl(page).href).toBe("https://octo-cat.github.io/stats/tallied.json");
    expect(cardUrl(page, "rhythm").href).toBe("https://octo-cat.github.io/stats/cards/rhythm.svg");
    expect(cardUrl(page, "rhythm", "narrow").href).toBe("https://octo-cat.github.io/stats/cards/rhythm-narrow.svg");
    expect(snippetUrl(page).href).toBe("https://octo-cat.github.io/stats/cards/README.md");
    expect(trophyUrl(page, "night-owl").href).toBe("https://octo-cat.github.io/stats/cards/trophies/night-owl.svg");
  });

  test("the runs link is the repo's Actions page", () => {
    expect(runsUrl({ owner: "octo-cat", repo: "stats" })).toBe("https://github.com/octo-cat/stats/actions");
  });
});

describe("published", () => {
  test("asks for a published image by the time the data file was made, leaving the address a README links to as it is", () => {
    const page = new URL("https://octo-cat.github.io/stats/dashboard/");
    const card = cardUrl(page, "activity");
    const shown = published(card, "2026-12-25T10:10:47Z");
    expect(shown.href).toBe("https://octo-cat.github.io/stats/cards/activity.svg?v=2026-12-25T10%3A10%3A47Z");
    expect(card.href).toBe("https://octo-cat.github.io/stats/cards/activity.svg");
    // A new publish is a new address; the same publish, the same one.
    expect(published(card, "2026-12-26T10:10:47Z").href).not.toBe(shown.href);
    expect(published(trophyUrl(page, "full-tally"), "2026-12-25T10:10:47Z").search).toBe("?v=2026-12-25T10%3A10%3A47Z");
  });
});
