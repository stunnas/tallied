import { describe, expect, test } from "bun:test";
import { freshness, MAX_HOURS, siteAddress } from "./freshness.ts";

const NOW = new Date("2026-12-13T14:00:00Z");
const file = (generatedAt: unknown) => JSON.stringify({ schemaVersion: "0.9.0", generatedAt });

describe("freshness", () => {
  test("a file from today's run is fresh", () => {
    expect(freshness(file("2026-12-13T06:05:00Z"), NOW)).toEqual({ ok: true, hours: 7.916666666666667 });
  });

  test("a file just inside the limit is fresh, and just past it isn't", () => {
    const at = (hours: number) => new Date(NOW.getTime() - hours * 3_600_000).toISOString();
    expect(freshness(file(at(MAX_HOURS - 0.1)), NOW).ok).toBe(true);
    const stale = freshness(file(at(MAX_HOURS + 0.1)), NOW);
    expect(stale.ok).toBe(false);
    expect(stale.ok ? "" : stale.problem).toContain(`36 hours old, more than ${MAX_HOURS}`);
    expect(stale.ok ? "" : stale.problem).toContain("may be turned off");
  });

  test("text that isn't JSON, or has no usable generatedAt, fails", () => {
    expect(freshness("<html>", NOW)).toEqual({ ok: false, problem: "tallied.json isn't JSON." });
    expect(freshness(file(undefined), NOW).ok).toBe(false);
    expect(freshness(file("yesterday"), NOW).ok).toBe(false);
    expect(freshness(file(12345), NOW).ok).toBe(false);
  });

  test("a generatedAt in the future fails, past a little clock drift", () => {
    expect(freshness(file("2026-12-13T14:30:00Z"), NOW).ok).toBe(true);
    expect(freshness(file("2026-12-13T16:00:00Z"), NOW).ok).toBe(false);
  });
});

describe("siteAddress", () => {
  test("takes a plain https address of a tallied.json", () => {
    expect(siteAddress("https://octo-cat.github.io/stats/tallied.json")?.href).toBe(
      "https://octo-cat.github.io/stats/tallied.json",
    );
  });

  test("refuses anything else", () => {
    for (const value of [
      undefined,
      "",
      "http://octo-cat.github.io/stats/tallied.json",
      "https://octo-cat.github.io/stats/",
      "https://user:pass@octo-cat.github.io/stats/tallied.json",
      "https://octo-cat.github.io/stats/tallied.json?x=1",
      "https://octo-cat.github.io/stats/tallied.json#x",
      "not a url",
    ]) {
      expect(siteAddress(value)).toBeUndefined();
    }
  });
});
