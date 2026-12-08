import { describe, expect, test } from "bun:test";
import { lookFile } from "@tallied/core";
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

  test("gives the cards section with only the changed settings, in tallied.yml's order", () => {
    expect(settingsFor(published, { ...same, languageMarks: "square", preset: "deep-sea" })).toBe(
      "cards:\n  preset: deep-sea\n  languageMarks: square\n",
    );
  });
});

test("snippetFor is the run's own <img> line", () => {
  expect(snippetFor("https://octo-cat.github.io/stats/cards/rhythm.svg", "Rhythm")).toBe(
    '<img src="https://octo-cat.github.io/stats/cards/rhythm.svg" alt="Rhythm" dir="auto">',
  );
});
