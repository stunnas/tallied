import { describe, expect, test } from "bun:test";
import { DRAFT_KEY, keepDraft, keptDraft } from "./settings-store.ts";

/** A session storage that holds what it's given, as the browser's does. */
const memory = () => {
  const items = new Map<string, string>();
  return {
    items,
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  };
};

const DRAFT = { original: "a: 1\n", text: "a: 2\n", history: ["a: 1\n"] };

describe("keeping the draft in session storage", () => {
  test("keeps the texts only, and gives them back", () => {
    const storage = memory();
    keepDraft(storage, { ...DRAFT, issues: ["not kept"] } as typeof DRAFT);
    expect(JSON.parse(storage.items.get(DRAFT_KEY) ?? "")).toEqual(DRAFT);
    expect(keptDraft(storage)).toEqual(DRAFT);
  });

  test("keeps the PR it was saved as, on GitHub only", () => {
    const storage = memory();
    const saved = { url: "https://github.com/octo-cat/stats/pull/7", text: "a: 2\n" };
    keepDraft(storage, { ...DRAFT, saved });
    expect(keptDraft(storage)).toEqual({ ...DRAFT, saved });
    storage.setItem(DRAFT_KEY, JSON.stringify({ ...DRAFT, saved: { url: "https://example.com/pull/7", text: "" } }));
    expect(keptDraft(storage)).toBeUndefined();
  });

  test("none kept, none given; and keeping none removes the one kept", () => {
    const storage = memory();
    expect(keptDraft(storage)).toBeUndefined();
    keepDraft(storage, DRAFT);
    keepDraft(storage, undefined);
    expect(storage.items.has(DRAFT_KEY)).toBe(false);
  });

  test("anything else under its key is removed, not opened", () => {
    for (const stored of [
      "{",
      "[]",
      '"a: 1"',
      JSON.stringify({ ...DRAFT, history: [1] }),
      JSON.stringify({ text: "" }),
      JSON.stringify({ ...DRAFT, saved: null }),
      JSON.stringify({ ...DRAFT, saved: "x" }),
      JSON.stringify({ ...DRAFT, saved: { url: "https://github.com/octo-cat/stats/pull/7" } }),
      JSON.stringify({ ...DRAFT, saved: { url: "https://github.com/octo-cat/stats", text: "" } }),
      JSON.stringify({ ...DRAFT, saved: { url: "https://github.com.evil.example/a/b/pull/1", text: "" } }),
      JSON.stringify({ ...DRAFT, saved: { url: "http://github.com/a/b/pull/1", text: "" } }),
    ]) {
      const storage = memory();
      storage.setItem(DRAFT_KEY, stored);
      expect(keptDraft(storage)).toBeUndefined();
      expect(storage.items.has(DRAFT_KEY)).toBe(false);
    }
  });

  test("a draft that no longer fits leaves nothing older behind for a reload to bring back", () => {
    const storage = memory();
    keepDraft(storage, DRAFT);
    const full = {
      ...storage,
      setItem: () => {
        throw new Error("full");
      },
    };
    keepDraft(full, { ...DRAFT, text: "a: 3\n" });
    expect(keptDraft(storage)).toBeUndefined();
  });

  test("storage that's blocked or full keeps nothing, and nothing throws", () => {
    const blocked = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("full");
      },
      removeItem: () => {
        throw new Error("blocked");
      },
    };
    expect(() => keepDraft(blocked, DRAFT)).not.toThrow();
    expect(() => keepDraft(blocked, undefined)).not.toThrow();
    expect(keptDraft(blocked)).toBeUndefined();
  });
});
