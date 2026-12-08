import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { parse } from "opentype.js";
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

/** The signs Tallied's own card words use beyond ASCII: the middle dot between facts, the em dash, the ellipsis. */
const SIGNS = ["·", "—", "…"];

test("every preset's chain of faces draws ASCII and Tallied's signs, in every type style", () => {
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
