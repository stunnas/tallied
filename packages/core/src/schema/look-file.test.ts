import { describe, expect, test } from "bun:test";
import { config } from "../publish/publish-test-data.ts";
import { type LookFile, lookFile, lookFileText, MAX_LOOK_FILE_BYTES, readLookFile } from "./look-file.ts";
import { SCHEMA_VERSION } from "./version.ts";

const look = (): LookFile => lookFile(config(), "octo-cat");
const text = (value: unknown) => JSON.stringify(value);
const issuesOf = (value: unknown) => {
  const read = readLookFile(text(value));
  return read.ok ? [] : read.issues.map((issue) => `${issue.path}: ${issue.message}`);
};

describe("lookFile", () => {
  test("holds the run's card settings, the languages setting and the login, at this schema version", () => {
    const resolved = config({
      languages: { top: 6, minShare: 0.02 },
      cards: {
        layout: "ledger",
        preset: "synthwave",
        mode: "dark",
        languageColors: "preset",
        languageMarks: "square",
        languageLogos: "recolor",
        languageColorOverrides: { TypeScript: "#ABCDEF" },
        trophies: ["night-owl"],
      },
    });
    expect(lookFile(resolved, "octo-cat")).toEqual({
      schemaVersion: SCHEMA_VERSION,
      login: "octo-cat",
      languages: { top: 6, minShare: 0.02 },
      cards: {
        layout: "ledger",
        preset: "synthwave",
        mode: "dark",
        languageColors: "preset",
        languageMarks: "square",
        languageLogos: "recolor",
        languageColorOverrides: { TypeScript: "#abcdef" },
        trophies: ["night-owl"],
      },
    });
  });

  test("never holds cards.scoped, which can name a private repo by its node ID", () => {
    const resolved = config({ cards: { scoped: [{ card: "activity", repo: "R_kgDOprivate1" }] } });
    const written = lookFileText(lookFile(resolved, "octo-cat"));
    expect(written).not.toContain("scoped");
    expect(written).not.toContain("R_kgDOprivate1");
  });

  test("leaves languageColors out when tallied.yml does, so the renderer picks by preset", () => {
    expect("languageColors" in look().cards).toBe(false);
  });

  test("reads back as written", () => {
    expect(readLookFile(lookFileText(look()))).toEqual({ ok: true, value: look() });
  });
});

describe("readLookFile", () => {
  test("refuses a file too large to be a look, unread", () => {
    expect(readLookFile(" ".repeat(MAX_LOOK_FILE_BYTES + 1))).toEqual({
      ok: false,
      issues: [{ path: "", message: `is larger than ${MAX_LOOK_FILE_BYTES} bytes` }],
    });
  });

  test("refuses text that isn't JSON", () => {
    expect(readLookFile("{ nope")).toEqual({ ok: false, issues: [{ path: "", message: "is not valid JSON" }] });
  });

  test("says how a file from another Tallied compares", () => {
    const older = readLookFile(text({ ...look(), schemaVersion: "0.0.1" }));
    expect(older.ok ? undefined : "version" in older && older.version).toBe("older");
    const newer = readLookFile(text({ ...look(), schemaVersion: "99.0.0" }));
    expect(newer.ok ? undefined : "version" in newer && newer.version).toBe("newer");
  });

  test("refuses fields it doesn't know, a bad login, and values outside the config's own rules", () => {
    expect(issuesOf({ ...look(), scoped: [] }).length).toBeGreaterThan(0);
    expect(issuesOf({ ...look(), login: "not a login" }).length).toBeGreaterThan(0);
    expect(issuesOf({ ...look(), cards: { ...look().cards, preset: "neon" } }).length).toBeGreaterThan(0);
    expect(issuesOf({ ...look(), languages: { top: 20, minShare: 0.01 } }).length).toBeGreaterThan(0);
    expect(issuesOf({ ...look(), cards: { ...look().cards, trophies: ["a", "b", "c", "d"] } }).length).toBeGreaterThan(
      0,
    );
    expect(
      issuesOf({ ...look(), cards: { ...look().cards, languageColorOverrides: { TypeScript: "#ABCDEF" } } }).length,
    ).toBeGreaterThan(0);
  });

  test("refuses a language a card never shows, and a trophy core doesn't have or one repeated", () => {
    const cards = look().cards;
    expect(
      issuesOf({ ...look(), cards: { ...cards, languageColorOverrides: { "my-secret-repo": "#000000" } } }),
    ).toEqual(["/cards/languageColorOverrides/my-secret-repo: isn't a language name a card shows, or Other"]);
    expect(
      issuesOf({ ...look(), cards: { ...cards, languageColorOverrides: { TSX: "#000000", Other: "#111111" } } }),
    ).toEqual(["/cards/languageColorOverrides/TSX: isn't a language name a card shows, or Other"]);
    expect(issuesOf({ ...look(), cards: { ...cards, trophies: ["night-owl", "not-a-trophy", "night-owl"] } })).toEqual([
      "/cards/trophies/1: isn't a trophy",
      "/cards/trophies/2: repeats another trophy",
    ]);
  });
});
