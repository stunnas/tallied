import { describe, expect, test } from "bun:test";
import { config } from "../publish/publish-test-data.ts";
import { TROPHY_IDS } from "../trophies/trophies.ts";
import {
  type LookFile,
  type LookFileRead,
  lookFile,
  lookFileText,
  MAX_LOOK_FILE_BYTES,
  readLookFile,
} from "./look-file.ts";
import { SCHEMA_VERSION } from "./version.ts";

/** A config that sets every card setting the look file carries. */
const full = () =>
  config({
    languages: { top: 6, minShare: 0.02, hide: [] },
    cards: {
      layout: "ledger",
      preset: "synthwave",
      mode: "dark",
      languageColors: "preset",
      languageMarks: "square",
      languageLogos: "recolor",
      languageColorOverrides: { TypeScript: "#ABCDEF", Rust: "#123456", Other: "#000000" },
      trophies: ["night-owl", "full-tally"],
    },
  });
const look = (): LookFile => lookFile(config(), "octo-cat");
const issuesOf = (read: LookFileRead) => (read.ok ? [] : read.issues.map((i) => `${i.path}: ${i.message}`));
const read = (value: unknown) => readLookFile(JSON.stringify(value));
const withCards = (cards: Record<string, unknown>) => ({ ...look(), cards: { ...look().cards, ...cards } });

describe("lookFile", () => {
  test("holds the run's card settings, the languages setting and the login, at this schema version", () => {
    expect(lookFile(full(), "octo-cat")).toEqual({
      schemaVersion: SCHEMA_VERSION,
      login: "octo-cat",
      languages: { top: 6, minShare: 0.02, hide: [] },
      cards: {
        layout: "ledger",
        preset: "synthwave",
        mode: "dark",
        languageColors: "preset",
        languageMarks: "square",
        languageLogos: "recolor",
        languageColorOverrides: { TypeScript: "#abcdef", Rust: "#123456", Other: "#000000" },
        trophies: ["night-owl", "full-tally"],
      },
    });
  });

  test("never holds cards.scoped, which can name a private repo by its node ID", () => {
    const written = lookFileText(
      lookFile(config({ cards: { scoped: [{ card: "activity", repo: "R_kgDOprivate1" }] } }), "octo-cat"),
    );
    expect(written).not.toContain("scoped");
    expect(written).not.toContain("R_kgDOprivate1");
  });

  test("leaves languageColors out when tallied.yml does, so the renderer picks by preset", () => {
    expect("languageColors" in look().cards).toBe(false);
  });

  test("reads back as written, with every setting set and with none", () => {
    for (const value of [lookFile(full(), "octo-cat"), look()]) {
      expect(readLookFile(lookFileText(value))).toEqual({ ok: true, value });
    }
  });
});

describe("readLookFile", () => {
  test.each([
    ["text that isn't JSON", "{ not json"],
    ["an empty file", ""],
  ])("refuses %s", (_, text) => {
    expect(issuesOf(readLookFile(text))).toEqual([": is not valid JSON"]);
  });

  test("refuses a file over the size limit, counted in bytes, before parsing it", () => {
    expect(issuesOf(readLookFile(" ".repeat(MAX_LOOK_FILE_BYTES + 1)))).toEqual([
      `: is larger than ${MAX_LOOK_FILE_BYTES} bytes`,
    ]);
    const multiByte = `"${"é".repeat(MAX_LOOK_FILE_BYTES / 2)}"`;
    expect(multiByte.length).toBeLessThan(MAX_LOOK_FILE_BYTES);
    expect(issuesOf(readLookFile(multiByte))[0]).toStartWith(": is larger than");
  });

  test("reads a file exactly at the size limit", () => {
    const text = lookFileText(look());
    const padded = text + " ".repeat(MAX_LOOK_FILE_BYTES - new TextEncoder().encode(text).length);
    expect(readLookFile(padded).ok).toBe(true);
  });

  test.each([
    ["missing", undefined, `is missing or not a version such as ${SCHEMA_VERSION}`, "invalid"],
    ["not a version", "abc", `is missing or not a version such as ${SCHEMA_VERSION}`, "invalid"],
    ["newer", "99.0.0", `is newer than this version of Tallied reads (${SCHEMA_VERSION})`, "newer"],
    ["older", "0.0.1", `is older than this version of Tallied reads (${SCHEMA_VERSION})`, "older"],
  ])("a schemaVersion that's %s, with how it compares", (_, schemaVersion, message, version) => {
    const result = read({ ...look(), schemaVersion });
    expect(issuesOf(result)).toEqual([`/schemaVersion: ${message}`]);
    expect(result).toMatchObject({ ok: false, version });
  });

  test("JSON that isn't an object has an invalid version; a current file that fails its schema has none", () => {
    for (const text of ["null", "[]", "42"])
      expect(readLookFile(text)).toMatchObject({ ok: false, version: "invalid" });
    expect("version" in read({ ...look(), scoped: [] })).toBe(false);
  });

  test.each([
    ["a login that isn't a GitHub login", { ...look(), login: "not a login" }, "/login"],
    ["a preset Tallied doesn't have", withCards({ preset: "neon" }), "/cards/preset"],
    [
      "a languages setting outside tallied.yml's range",
      { ...look(), languages: { top: 20, minShare: 0.01, hide: [] } },
      "/languages/top",
    ],
    ["more trophies than the profile card shows", withCards({ trophies: TROPHY_IDS.slice(0, 4) }), "/cards/trophies"],
    [
      "a color in capitals, which the run never writes",
      withCards({ languageColorOverrides: { Rust: "#ABCDEF" } }),
      "/cards/languageColorOverrides/Rust",
    ],
  ])("refuses %s, at its place", (_, value, path) => {
    const issues = issuesOf(read(value));
    expect(issues.length).toBeGreaterThan(0);
    expect(issues.every((issue) => issue.startsWith(`${path}`))).toBe(true);
  });

  test("refuses a field it doesn't know, at the file's root, without naming it", () => {
    expect(issuesOf(read({ ...look(), scoped: [] }))).toEqual([": must not have additional properties"]);
  });

  test("refuses a language a card never shows, by tallied.yml's own rules, and accepts Other and a counted name", () => {
    expect(issuesOf(read(withCards({ languageColorOverrides: { "my-secret-repo": "#000000" } })))).toEqual([
      "/cards/languageColorOverrides/my-secret-repo: isn't a language name Linguist gives, or Other",
    ]);
    expect(issuesOf(read(withCards({ languageColorOverrides: { typescript: "#000000" } })))).toEqual([
      "/cards/languageColorOverrides/typescript: isn't a language name Linguist gives, or Other",
    ]);
    expect(issuesOf(read(withCards({ languageColorOverrides: { TSX: "#000000" } })))).toEqual([
      "/cards/languageColorOverrides/TSX: counts as TypeScript, its Linguist group; set the color there",
    ]);
    expect(read(withCards({ languageColorOverrides: { TypeScript: "#000000", Other: "#111111" } })).ok).toBe(true);
  });

  test("carries the hidden languages, and refuses one tallied.yml's own rules would", () => {
    expect(lookFile(config({ languages: { hide: ["Python"] } }), "octo-cat").languages.hide).toEqual(["Python"]);
    const withHide = (hide: string[]) => ({ ...look(), languages: { ...look().languages, hide } });
    expect(read(withHide(["Python"])).ok).toBe(true);
    expect(issuesOf(read(withHide(["Other", "Python", "Python"])))).toEqual([
      "/languages/hide/2: lists this language twice",
      "/languages/hide/0: is Other, which already holds what no name shows",
    ]);
  });

  test("refuses a trophy core doesn't have, and one named twice", () => {
    expect(issuesOf(read(withCards({ trophies: ["night-owl", "not-a-trophy", "night-owl"] })))).toEqual([
      "/cards/trophies/2: repeats another trophy",
      "/cards/trophies/1: isn't a trophy",
    ]);
  });
});
