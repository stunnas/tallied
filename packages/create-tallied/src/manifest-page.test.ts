import { describe, expect, test } from "bun:test";
import { request } from "node:http";
import { escapeHtml, GITHUB_NEW_APP, INSTALL_PAGE, manifestPage, startPage } from "./manifest-page.ts";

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
      // The browser that brings the code waits until the page is closed.
      const answered = at(`/callback?code=abc-123&state=${STATE}`);
      expect(await page.code).toBe("abc-123");
      page.close();
      expect(await answered).toBe(200);
    } finally {
      page.close();
    }
  });

  test("takes the code once: a second callback, even with the state, is refused", async () => {
    const page = await manifestPage().start(STATE, manifest);
    try {
      const first = fetch(new URL(`/callback?code=abc&state=${STATE}`, page.url));
      await page.code;
      const second = await fetch(new URL(`/callback?code=def&state=${STATE}`, page.url));
      expect(second.status).toBe(400);
      // A reload or a link already used gets a page saying so, not a blank one.
      expect(await second.text()).toContain("This link was already used");
      page.close();
      expect((await first).status).toBe(200);
    } finally {
      page.close();
    }
  });

  test("sends the waiting browser on to the install page it's closed with, in the same tab", async () => {
    const page = await manifestPage().start(STATE, manifest);
    const install = "https://github.com/apps/someone-tallied/installations/new";
    try {
      const answered = fetch(new URL(`/callback?code=abc&state=${STATE}`, page.url), { redirect: "manual" });
      await page.code;
      page.close(install);
      const response = await answered;
      expect(response.status).toBe(303);
      expect(response.headers.get("location")).toBe(install);
      expect(response.headers.get("referrer-policy")).toBe("no-referrer");
    } finally {
      page.close();
    }
  });

  test("sends it nowhere but an install page: anything else gets the go-back page", async () => {
    for (const next of [
      "https://evil.example/apps/x/installations/new",
      "https://github.com/settings/apps",
      "javascript:x",
      "http://github.com/apps/x/installations/new",
      "https://github.com/apps/x/installations/new?x=1",
      "https://github.com/apps/x/installations/new/",
      "https://github.com/apps/X/installations/new",
      "https://github.com/apps/x/installations/new\nhttps://evil.example",
    ]) {
      expect(INSTALL_PAGE.test(next)).toBe(false);
      const page = await manifestPage().start(STATE, manifest);
      try {
        const answered = fetch(new URL(`/callback?code=abc&state=${STATE}`, page.url), { redirect: "manual" });
        await page.code;
        page.close(next);
        const response = await answered;
        expect(response.status).toBe(200);
        expect(await response.text()).toContain("Go back to your terminal");
      } finally {
        page.close();
      }
    }
  });

  test("stops waiting on the browser after its hold time, saying to go back to the terminal", async () => {
    const page = await manifestPage(60_000, 50).start(STATE, manifest);
    try {
      const response = await fetch(new URL(`/callback?code=abc&state=${STATE}`, page.url));
      expect(response.status).toBe(200);
      expect(await response.text()).toContain("Go back to your terminal");
    } finally {
      page.close();
    }
  });

  test("stops once the browser has its answer, so nothing more reaches it", async () => {
    const page = await manifestPage().start(STATE, manifest);
    try {
      const answered = fetch(new URL(`/callback?code=abc&state=${STATE}`, page.url));
      await page.code;
      page.close();
      await answered;
      // The server stops once the callback's response has finished; give that a moment.
      await new Promise((resolve) => setTimeout(resolve, 50));
      await expect(fetch(page.url)).rejects.toThrow();
    } finally {
      page.close();
    }
  });

  test("stops when the browser gives up waiting, whether before or after it's closed", async () => {
    for (const order of ["drop, then close", "close, then drop"] as const) {
      const page = await manifestPage(60_000, 60_000).start(STATE, manifest);
      const browser = new AbortController();
      try {
        const answered = fetch(new URL(`/callback?code=abc&state=${STATE}`, page.url), {
          signal: browser.signal,
        }).catch(() => undefined);
        await page.code;
        if (order === "drop, then close") {
          browser.abort();
          await answered;
          await new Promise((resolve) => setTimeout(resolve, 50));
          page.close("https://github.com/apps/x/installations/new");
        } else {
          page.close("https://github.com/apps/x/installations/new");
          browser.abort();
          await answered;
        }
        await new Promise((resolve) => setTimeout(resolve, 50));
        await expect(fetch(page.url)).rejects.toThrow();
      } finally {
        page.close();
      }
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
