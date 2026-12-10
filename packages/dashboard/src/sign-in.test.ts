import { describe, expect, test } from "bun:test";
import {
  type Browser,
  forget,
  keptSession,
  loginAddress,
  SESSION_KEY,
  SESSION_MAX_MS,
  signInAddress,
  takeSignIn,
} from "./sign-in.ts";

const NOW = Date.UTC(2026, 11, 10, 12);
// Made up, and built at run time so no secret scanner mistakes it for a real token.
const TOKEN = `ghu_${"Test".repeat(8)}`;

/** A browser at `href`, with session storage in a Map, recording the address the page moves to. */
function browser(href: string, embedded = false) {
  const store = new Map<string, string>();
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

const back = (token = TOKEN, expires = NOW + 3600_000) =>
  `https://octo-cat.github.io/stats/dashboard/#${new URLSearchParams({ "tallied-token": token, expires: String(expires) })}`;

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

  test("Sign in goes to the Worker's /login", () => {
    expect(loginAddress(new URL("https://tallied-sign-in.octo-cat.workers.dev"))).toBe(
      "https://tallied-sign-in.octo-cat.workers.dev/login",
    );
  });
});

describe("taking a sign-in from the address", () => {
  test("keeps a good token in the tab, and moves the page to Settings with no token in its address", () => {
    const { b, store, moved } = browser(back());
    expect(takeSignIn(b)).toEqual({ token: TOKEN, expires: NOW + 3600_000 });
    expect(moved).toEqual(["https://octo-cat.github.io/stats/dashboard/#settings"]);
    expect(JSON.parse(store.get(SESSION_KEY) ?? "null")).toEqual({ token: TOKEN, expires: NOW + 3600_000 });
  });

  test("never keeps more than 8 hours, whatever the address says", () => {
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

  test("is never read on a framed page, and Sign out forgets it", () => {
    const { b, store } = browser("https://octo-cat.github.io/stats/dashboard/", true);
    store.set(SESSION_KEY, JSON.stringify({ token: TOKEN, expires: NOW + 60_000 }));
    expect(keptSession(b)).toBeUndefined();
    forget(b.storage);
    expect(store.has(SESSION_KEY)).toBe(false);
  });
});
