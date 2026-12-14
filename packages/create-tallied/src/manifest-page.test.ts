import { describe, expect, test } from "bun:test";
import { request } from "node:http";
import { escapeHtml, GITHUB_NEW_APP, manifestPage, startPage } from "./manifest-page.ts";

const STATE = "a".repeat(48);
const manifest = (redirect: string) => ({ name: `x"<y>'&`, redirect_url: redirect });

/** A GET with a chosen Host header, which fetch won't let a test set. */
function getWithHost(url: string, host: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const req = request(url, { headers: { host } }, (res) => {
      res.resume();
      resolve(res.statusCode ?? 0);
    });
    req.on("error", reject);
    req.end();
  });
}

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
  test("listens on 127.0.0.1, builds the manifest from its own callback, and serves the start page unframed", async () => {
    const page = await manifestPage().start(STATE, manifest);
    try {
      expect(page.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/$/);
      const response = await fetch(page.url);
      expect(response.headers.get("x-frame-options")).toBe("DENY");
      expect(response.headers.get("x-content-type-options")).toBe("nosniff");
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(await response.text()).toContain(escapeHtml(`"redirect_url":"${page.url}callback"`));
    } finally {
      page.close();
    }
  });

  test("answers only requests addressed to its own host and port", async () => {
    const page = await manifestPage().start(STATE, manifest);
    try {
      expect(await getWithHost(page.url, "rebound.example.com")).toBe(400);
      expect(await getWithHost(page.url, "localhost")).toBe(400);
      expect(await getWithHost(page.url, new URL(page.url).host)).toBe(200);
    } finally {
      page.close();
    }
  });

  test("takes the code only with its state, and nothing else", async () => {
    const page = await manifestPage().start(STATE, manifest);
    try {
      const at = (path: string, init?: RequestInit) => fetch(new URL(path, page.url), init).then((r) => r.status);
      expect(await at(`/callback?code=abc&state=${"b".repeat(48)}`)).toBe(400);
      expect(await at(`/callback?code=a%20b&state=${STATE}`)).toBe(400);
      expect(await at("/callback?code=abc")).toBe(400);
      expect(await at(`/callback?state=${STATE}`)).toBe(400);
      expect(await at("/favicon.ico")).toBe(404);
      expect(await at("/", { method: "POST" })).toBe(405);
      expect(await at(`/callback?code=abc-123&state=${STATE}`)).toBe(200);
      expect(await page.code).toBe("abc-123");
    } finally {
      page.close();
    }
  });

  test("stops itself once the code is in, so nothing more reaches it", async () => {
    const page = await manifestPage().start(STATE, manifest);
    try {
      await fetch(new URL(`/callback?code=abc&state=${STATE}`, page.url));
      await page.code;
      // The server stops once the callback's response has finished; give that a moment.
      await new Promise((resolve) => setTimeout(resolve, 50));
      await expect(fetch(page.url)).rejects.toThrow();
    } finally {
      page.close();
    }
  });

  test("gives up waiting for the code after its time limit, and stops", async () => {
    const page = await manifestPage(50).start(STATE, manifest);
    try {
      await expect(page.code).rejects.toThrow("timed out");
      await expect(fetch(page.url)).rejects.toThrow();
    } finally {
      page.close();
    }
  });
});
