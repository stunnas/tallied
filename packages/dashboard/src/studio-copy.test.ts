import { describe, expect, test } from "bun:test";
import { lookFile, SCHEMA_VERSION } from "@tallied/core";
import { readConfig } from "@tallied/core/read-config";
import { config } from "@tallied/core/test-data";
import { settingsFor, snippetFor } from "./studio-copy.ts";

const published = lookFile(config(), "octo-cat").cards;
const same = {
  layout: published.layout,
  preset: published.preset,
  mode: published.mode,
  languageMarks: published.languageMarks,
};

describe("settingsFor", () => {
  test("gives nothing when the chosen look is the published one", () => {
    expect(settingsFor(published, same)).toBeUndefined();
  });

  test("gives every changed setting, in tallied.yml's order, as lines tallied.yml reads as that look", () => {
    const chosen = { layout: "ledger", preset: "matrix", mode: "dark", languageMarks: "square" } as const;
    const lines = settingsFor(published, chosen);
    expect(lines).toBe("  layout: ledger\n  preset: matrix\n  mode: dark\n  languageMarks: square");
    const yml = [
      `schemaVersion: ${SCHEMA_VERSION}`,
      "sources:",
      "  - label: s1",
      "    kind: github",
      "    secret: TALLIED_SOURCE_1",
      "cards:",
      "  trophies: [night-owl]",
      lines,
    ].join("\n");
    // Pasted under a cards section that's already there, as the panel says.
    const read = readConfig(yml);
    expect(read.ok ? read.value.cards : read).toMatchObject({ ...chosen, trophies: ["night-owl"] });
  });

  test("gives the cards section with only the changed settings, in tallied.yml's order", () => {
    expect(settingsFor(published, { ...same, languageMarks: "square", preset: "deep-sea" })).toBe(
      "  preset: deep-sea\n  languageMarks: square",
    );
  });
});

test("snippetFor is the run's own <img> line", () => {
  expect(snippetFor("https://octo-cat.github.io/stats/cards/rhythm.svg", "Rhythm")).toBe(
    '<img src="https://octo-cat.github.io/stats/cards/rhythm.svg" alt="Rhythm" dir="auto">',
  );
});
