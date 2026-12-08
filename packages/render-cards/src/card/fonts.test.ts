import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { parse } from "opentype.js";
import { LANGUAGE_LOGOS } from "../cards/language-logos.ts";
import { chooseFace } from "../fonts/faces.ts";
import { chainFor } from "./fonts.ts";
import { PRESETS, TYPE_STYLES } from "./theme.ts";

const FONTS = new URL("../../fonts/", import.meta.url);
const fonts = new Map<string, ReturnType<typeof parse>>();
const fontAt = (path: string) => {
  let font = fonts.get(path);
  if (font === undefined) {
    const bytes = readFileSync(new URL(path, FONTS));
    font = parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
    fonts.set(path, font);
  }
  return font;
};

/**
 * Every sign a card draws beyond ASCII: the middle dot between facts, the em dash, the ellipsis, and the marks some
 * logos' owners ask for after a language's name (™, ®), taken from the logos themselves so the list can't drift.
 * (Logo credits, which may hold ©, are only in a card's metadata, never drawn.)
 */
const SIGNS = [
  "·",
  "—",
  "…",
  ...new Set(
    Object.values(LANGUAGE_LOGOS).flatMap((logo) =>
      logo.color === "own" && logo.mark !== undefined ? [logo.mark] : [],
    ),
  ),
];

test("every preset's chain of faces draws ASCII and every sign a card draws, in every type style", () => {
  expect(SIGNS).toEqual(expect.arrayContaining(["™", "®"]));
  // So a card holding only ASCII names (Linguist's languages, GitHub's repos and logins) and Tallied's own words needs
  // no font from elsewhere, which the dashboard's Card studio relies on: it gives the renderer none.
  const ascii = Array.from({ length: 0x7f - 0x20 }, (_, i) => String.fromCharCode(0x20 + i));
  for (const preset of PRESETS) {
    for (const style of TYPE_STYLES) {
      const chain = chainFor(preset, style).map((request) => fontAt(chooseFace(request).path));
      const missing = [...ascii, ...SIGNS].filter((c) => chain.every((font) => font.charToGlyphIndex(c) === 0));
      expect([preset, style, missing]).toEqual([preset, style, []]);
    }
  }
});

test("a face that lacks a sign leaves it to the next face in its chain", () => {
  // Synthwave's display face, Orbitron, has no middle dot; its text face, Geist, draws it.
  const chain = chainFor("synthwave", "hero-figure").map((request) => request.family);
  expect(chain[0]).toBe("Orbitron");
  expect(fontAt(chooseFace({ family: "Orbitron", weight: 700 }).path).charToGlyphIndex("·")).toBe(0);
  expect(chain).toContain("Geist");
});
