import { describe, expect, test } from "bun:test";
import { MAX_SIGN_IN_ADDRESS } from "../../action/src/dashboard.ts";
import { handle, TOKEN_MAX_SECONDS } from "../../worker/src/worker.ts";
import {
  type Browser,
  forget,
  keptSession,
  loadSignIn,
  loginAddress,
  MAX_ADDRESS,
  NONCE_KEY,
  SESSION_KEY,
  SESSION_MAX_MS,
  signInAddress,
  startSignIn,
  takeSignIn,
} from "./sign-in.ts";

const NOW = Date.UTC(2026, 11, 10, 12);
// Made up, and built at run time so no secret scanner mistakes it for a real token.
const TOKEN = `ghu_${"Test".repeat(8)}`;
// The one-time code this tab kept when it started the sign-in, as Sign in makes it.
const NONCE = "N0nce".repeat(9).slice(0, 43);

/**
 * A browser at `href`, with session storage in a Map holding the nonce of a sign-in it started (unless `nonce` is
 * null), recording the address the page moves to.
 */
function browser(href: string, embedded = false, nonce: string | null = NONCE) {
  const store = new Map<string, string>(nonce === null ? [] : [[NONCE_KEY, nonce]]);
  const moved: string[] = [];
  const b: Browser = {
    location: { href },
    history: { replaceState: (_data, _unused, url) => void moved.push(url) },
    storage: {
      getItem: (key) => store.get(key) ?? null,
      setItem: (key, value) => void store.set(key, value),
      removeItem: (key) => void store.delete(key),
    },
    embedded,
    now: () => NOW,
  };
  return { b, store, moved };
}

const back = (token = TOKEN, expires = NOW + 3600_000, nonce = NONCE) =>
  `https://octo-cat.github.io/stats/dashboard/#${new URLSearchParams({ "tallied-token": token, expires: String(expires), nonce })}`;

describe("the sign-in Worker's address", () => {
  test("is read from sign-in.json only as a plain https origin", () => {
    expect(signInAddress('{"url":"https://tallied-sign-in.octo-cat.workers.dev"}')?.href).toBe(
      "https://tallied-sign-in.octo-cat.workers.dev/",
    );
    for (const text of [
      undefined,
      "not json",
      "{}",
      '{"url":"http://tallied-sign-in.octo-cat.workers.dev"}',
      '{"url":"https://tallied-sign-in.octo-cat.workers.dev/login"}',
      '{"url":"https://tallied-sign-in.octo-cat.workers.dev:8443"}',
      '{"url":"https://user@tallied-sign-in.octo-cat.workers.dev"}',
      '{"url":"https://tallied-sign-in.octo-cat.workers.dev/?x"}',
      '{"url":"javascript:alert(1)"}',
      '{"url":5}',
    ]) {
      expect([text, signInAddress(text)]).toEqual([text, undefined]);
    }
  });

  test("takes an address up to the Action's length limit, and not one past it", () => {
    expect(MAX_ADDRESS).toBe(MAX_SIGN_IN_ADDRESS);
    const origin = (length: number) => `https://${"a".repeat(length - "https://".length - ".dev".length)}.dev`;
    expect(signInAddress(JSON.stringify({ url: origin(MAX_ADDRESS) }))?.origin).toBe(origin(MAX_ADDRESS));
    expect(signInAddress(JSON.stringify({ url: origin(MAX_ADDRESS + 1) }))).toBeUndefined();
  });

  test("is loaded from the sign-in file, and is none when the file is missing or can't be fetched", async () => {
    const answer = (response: () => Promise<Response>) => (() => response()) as unknown as typeof fetch;
    const url = new URL("https://octo-cat.github.io/stats/dashboard/sign-in.json");
    const named = answer(async () => Response.json({ url: "https://tallied-sign-in.octo-cat.workers.dev" }));
    expect((await loadSignIn(url, named))?.origin).toBe("https://tallied-sign-in.octo-cat.workers.dev");
    expect(
      await loadSignIn(
        url,
        answer(async () => Response.json({})),
      ),
    ).toBeUndefined();
    expect(
      await loadSignIn(
        url,
        answer(async () => new Response("", { status: 404 })),
      ),
    ).toBeUndefined();
    expect(
      await loadSignIn(
        url,
        answer(() => Promise.reject(new Error("offline"))),
      ),
    ).toBeUndefined();
  });

  test("Sign in goes to the Worker's /login with the nonce it kept in the tab", () => {
    const worker = new URL("https://tallied-sign-in.octo-cat.workers.dev");
    expect(loginAddress(worker, NONCE)).toBe(`https://tallied-sign-in.octo-cat.workers.dev/login?nonce=${NONCE}`);
    const { b, store } = browser("https://octo-cat.github.io/stats/dashboard/#settings", false, null);
    expect(startSignIn(b.storage, worker, () => NONCE)).toBe(loginAddress(worker, NONCE));
    expect(store.get(NONCE_KEY)).toBe(NONCE);
  });

  test("a new nonce each time, in the form the Worker takes", () => {
    const worker = new URL("https://tallied-sign-in.octo-cat.workers.dev");
    const { b, store } = browser("https://octo-cat.github.io/stats/dashboard/", false, null);
    const first = new URL(startSignIn(b.storage, worker) ?? "").searchParams.get("nonce") ?? "";
    const second = new URL(startSignIn(b.storage, worker) ?? "").searchParams.get("nonce") ?? "";
    expect(first).toMatch(/^[\w-]{43}$/);
    expect(second).not.toBe(first);
    expect(store.get(NONCE_KEY)).toBe(second);
  });

  test("the address Sign in makes is one the Worker itself starts a sign-in from", async () => {
    const worker = new URL("https://tallied-sign-in.octo-cat.workers.dev");
    const { b } = browser("https://octo-cat.github.io/stats/dashboard/", false, null);
    // A Worker set up as a user's would be, with made-up values built at run time.
    const env = {
      CLIENT_ID: "Iv23liTalliedTest01",
      CLIENT_SECRET: "test".repeat(6),
      OWNER_ID: "4242",
      DASHBOARD_URL: "https://octo-cat.github.io/stats/dashboard/",
      STATE_KEY: "ab".repeat(32),
    };
    const response = await handle(new Request(startSignIn(b.storage, worker) ?? ""), env, () =>
      Promise.reject(new Error("/login asks GitHub nothing")),
    );
    expect(response.status).toBe(303);
    expect(new URL(response.headers.get("location") ?? "").origin).toBe("https://github.com");
  });

  test("won't start a sign-in where the browser can't keep the nonce", () => {
    const worker = new URL("https://tallied-sign-in.octo-cat.workers.dev");
    const blocked = () => {
      throw new Error("blocked");
    };
    expect(startSignIn({ getItem: blocked, setItem: blocked, removeItem: blocked }, worker)).toBeUndefined();
    // Storage that takes the value but doesn't keep it.
    expect(startSignIn({ getItem: () => null, setItem: () => undefined, removeItem: () => undefined }, worker)).toBe(
      undefined,
    );
  });
});

describe("taking a sign-in from the address", () => {
  test("keeps a good token in the tab, and moves the page to Settings with no token in its address", () => {
    const { b, store, moved } = browser(back());
    expect(takeSignIn(b)).toEqual({ token: TOKEN, expires: NOW + 3600_000 });
    expect(moved).toEqual(["https://octo-cat.github.io/stats/dashboard/#settings"]);
    expect(JSON.parse(store.get(SESSION_KEY) ?? "null")).toEqual({ token: TOKEN, expires: NOW + 3600_000 });
    // The nonce is used up.
    expect(store.has(NONCE_KEY)).toBe(false);
  });

  test("takes no token this tab didn't ask for: no nonce kept, another nonce, or none sent back", () => {
    for (const [name, href, kept] of [
      ["a link with someone else's token", back(), null],
      ["another sign-in's nonce", back(TOKEN, NOW + 3600_000, "Other".repeat(9)), NONCE],
      ["no nonce sent back", back().replace(/&nonce=[^&]*/, ""), NONCE],
      ["an empty nonce kept and sent", back(TOKEN, NOW + 3600_000, ""), ""],
    ] as const) {
      const { b, store, moved } = browser(href, false, kept);
      expect([name, takeSignIn(b)]).toEqual([name, undefined]);
      expect(moved).toEqual(["https://octo-cat.github.io/stats/dashboard/#settings"]);
      expect([name, store.size]).toEqual([name, 0]);
    }
  });

  test("takes only a GitHub App user token, from 20 to 255 characters", () => {
    const at = (length: number) => `ghu_${"a".repeat(length - 4)}`;
    for (const [token, kept] of [
      [at(19), false],
      [at(20), true],
      [at(255), true],
      [at(256), false],
      // A classic token, or another kind of GitHub token, isn't what the Worker hands over.
      [`ghp_${"a".repeat(36)}`, false],
      [`gho_${"a".repeat(36)}`, false],
      ["a".repeat(40), false],
    ] as const) {
      expect([token.length, takeSignIn(browser(back(token)).b) !== undefined]).toEqual([token.length, kept]);
    }
  });

  test("never keeps more than 8 hours, whatever the address says, as the Worker's token lasts", () => {
    expect(SESSION_MAX_MS).toBe(TOKEN_MAX_SECONDS * 1000);
    const { b } = browser(back(TOKEN, NOW + 10 * SESSION_MAX_MS));

    expect(takeSignIn(b)?.expires).toBe(NOW + SESSION_MAX_MS);
  });

  test("always clears the address, but keeps nothing framed, opened by another page, odd or expired", () => {
    for (const [href, embedded] of [
      [back(), true],
      [back("not a token!"), false],
      [back(TOKEN, NOW - 1), false],
      [back(TOKEN, Number.NaN), false],
    ] as const) {
      const { b, store, moved } = browser(href, embedded);
      expect(takeSignIn(b)).toBeUndefined();
      expect(moved).toEqual(["https://octo-cat.github.io/stats/dashboard/#settings"]);
      expect(store.size).toBe(0);
    }
  });

  test("does nothing on an address without a sign-in", () => {
    const { b, moved } = browser("https://octo-cat.github.io/stats/dashboard/#studio");
    expect(takeSignIn(b)).toBeUndefined();
    expect(moved).toEqual([]);
  });
});

describe("the kept sign-in", () => {
  test("is read back while it's good, and dropped once it expires or is malformed", () => {
    const { b, store } = browser("https://octo-cat.github.io/stats/dashboard/");
    store.set(SESSION_KEY, JSON.stringify({ token: TOKEN, expires: NOW + 60_000 }));
    expect(keptSession(b)).toEqual({ token: TOKEN, expires: NOW + 60_000 });
    for (const kept of [{ token: TOKEN, expires: NOW - 1 }, { token: "x", expires: NOW + 1 }, "garbage"]) {
      store.set(SESSION_KEY, typeof kept === "string" ? kept : JSON.stringify(kept));
      expect(keptSession(b)).toBeUndefined();
      expect(store.has(SESSION_KEY)).toBe(false);
    }
  });

  test("where storage is blocked, no sign-in is taken (no nonce could be kept), and nothing throws", () => {
    const blocked = () => {
      throw new Error("blocked");
    };
    const { b, moved } = browser(back());
    const b2: Browser = { ...b, storage: { getItem: blocked, setItem: blocked, removeItem: blocked } };
    expect(takeSignIn(b2)).toBeUndefined();
    expect(moved).toEqual(["https://octo-cat.github.io/stats/dashboard/#settings"]);
    expect(keptSession(b2)).toBeUndefined();
    expect(() => forget(b2.storage)).not.toThrow();
  });

  test("where storage keeps the nonce but won't take the session, the sign-in still counts for the page", () => {
    const { b, store } = browser(back());
    const full: Browser = {
      ...b,
      storage: {
        ...b.storage,
        setItem: () => {
          throw new Error("full");
        },
      },
    };
    expect(takeSignIn(full)).toEqual({ token: TOKEN, expires: NOW + 3600_000 });
    expect(store.has(SESSION_KEY)).toBe(false);
  });

  test("is never read on a framed page, and Sign out forgets it", () => {
    const { b, store } = browser("https://octo-cat.github.io/stats/dashboard/", true);
    store.set(SESSION_KEY, JSON.stringify({ token: TOKEN, expires: NOW + 60_000 }));
    expect(keptSession(b)).toBeUndefined();
    forget(b.storage);
    expect(store.has(SESSION_KEY)).toBe(false);
  });
});
