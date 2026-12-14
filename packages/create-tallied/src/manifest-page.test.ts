import { describe, expect, test } from "bun:test";
import { escapeHtml, GITHUB_NEW_APP, manifestPage, startPage } from "./manifest-page.ts";

const STATE = "a".repeat(48);
const manifest = (redirect: string) => ({ name: `x"<y>'&`, redirect_url: redirect });

describe("startPage", () => {
  test("posts the manifest to GitHub's new-App page with the state, escaped into the form", () => {
    const html = startPage(manifest("http://127.0.0.1:1/callback"), STATE);
    expect(html).toContain(`<form id="f" method="post" action="${GITHUB_NEW_APP}?state=${STATE}">`);
    expect(html).toContain(escapeHtml(JSON.stringify(manifest("http://127.0.0.1:1/callback"))));
    expect(html).not.toContain(`x"<y>`);
  });

  test("escapeHtml covers every character that could end an attribute or start a tag", () => {
    expect(escapeHtml(`&"'<>`)).toBe("&amp;&quot;&#39;&lt;&gt;");
  });
});

describe("manifestPage", () => {
  test("listens on 127.0.0.1, builds the manifest from its own callback, and serves the start page", async () => {
    const page = await manifestPage().start(STATE, manifest);
    try {
      expect(page.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/$/);
      const html = await (await fetch(page.url)).text();
      expect(html).toContain(escapeHtml(`"redirect_url":"${page.url}callback"`));
    } finally {
      page.close();
    }
  });

  test("takes the code only with the state it was given, and answers nothing else", async () => {
    const page = await manifestPage().start(STATE, manifest);
    try {
      const at = (path: string, init?: RequestInit) => fetch(new URL(path, page.url), init).then((r) => r.status);
      expect(await at(`/callback?code=abc&state=${"b".repeat(48)}`)).toBe(400);
      expect(await at(`/callback?code=a%20b&state=${STATE}`)).toBe(400);
      expect(await at("/favicon.ico")).toBe(404);
      expect(await at("/", { method: "POST" })).toBe(405);
      expect(await at(`/callback?code=abc-123&state=${STATE}`)).toBe(200);
      expect(await page.code).toBe("abc-123");
    } finally {
      page.close();
    }
  });

  test("gives up waiting for the code after its time limit", async () => {
    const page = await manifestPage(50).start(STATE, manifest);
    try {
      expect(page.code).rejects.toThrow("timed out");
      await page.code.catch(() => {});
    } finally {
      page.close();
    }
  });
});
