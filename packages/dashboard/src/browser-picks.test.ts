// The header's two picks, kept in the browser: what's stored is checked against the known choices, and storage that
// can't be read or written leaves the default (theme.ts and backdrops.ts). Neither module runs outside a browser, so
// this gives them the few browser parts they use.
import { beforeAll, describe, expect, test } from "bun:test";

const stored = new Map<string, string>();
let storage: "works" | "throws" = "works";
const g = globalThis as Record<string, unknown>;

beforeAll(() => {
  g.PRESET_TINTS = JSON.stringify({ signal: { light: { accent: "#2f4fe0", play: "#e0533d", page: "#f7f8fc" } } });
  g.localStorage = {
    getItem: (key: string) => {
      if (storage === "throws") throw new Error("blocked");
      return stored.get(key) ?? null;
    },
    setItem: (key: string, value: string) => {
      if (storage === "throws") throw new Error("blocked");
      stored.set(key, value);
    },
  };
  g.document = { documentElement: { dataset: {} as Record<string, string> } };
  g.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
});

describe("the background pick", () => {
  test("is CRT warp unless a known background is stored, and CRT warp when storage throws", async () => {
    const { savedBackdrop, saveBackdrop } = await import("./backdrops.ts");
    storage = "works";
    stored.clear();
    expect(savedBackdrop()).toBe("crt-warp");
    stored.set("tallied.backdrop", "no-such-background");
    expect(savedBackdrop()).toBe("crt-warp");
    saveBackdrop("glow");
    expect(savedBackdrop()).toBe("glow");
    saveBackdrop("pixel-blast");
    expect(savedBackdrop()).toBe("pixel-blast");
    storage = "throws";
    expect(savedBackdrop()).toBe("crt-warp");
    expect(() => saveBackdrop("crt-warp")).not.toThrow();
  });

  test("takes a preset's tint only for a preset the build listed", async () => {
    const { presetTint } = await import("./backdrops.ts");
    expect(presetTint("signal", "light")).toEqual({ accent: "#2f4fe0", play: "#e0533d", page: "#f7f8fc" });
    expect(presetTint("no-such-preset", "light")).toBeUndefined();
    expect(presetTint("__proto__", "light")).toBeUndefined();
    expect(presetTint("constructor", "dark")).toBeUndefined();
  });
});

describe("the theme pick", () => {
  test("is the system's unless a known theme is stored, goes on the page, and survives storage that throws", async () => {
    const { pickTheme, startTheme } = await import("./theme.ts");
    const dataset = (g.document as { documentElement: { dataset: Record<string, string> } }).documentElement.dataset;
    storage = "works";
    stored.set("tallied.theme", "sepia");
    startTheme();
    expect(dataset.theme).toBeUndefined();
    pickTheme("light");
    expect([stored.get("tallied.theme"), dataset.theme]).toEqual(["light", "light"]);
    startTheme();
    expect(dataset.theme).toBe("light");
    pickTheme("system");
    expect(dataset.theme).toBeUndefined();
    storage = "throws";
    expect(() => pickTheme("dark")).not.toThrow();
    expect(dataset.theme).toBe("dark");
    startTheme();
    expect(dataset.theme).toBeUndefined();
  });
});
