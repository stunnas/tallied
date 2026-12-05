import { describe, expect, test } from "bun:test";
import type { LayoutContext } from "../../card/render.tsx";
import { renderSvg } from "../../jsx/render.ts";
import { breakInTwo, header, WORDMARKS, wordSplits } from "./blocks.tsx";

// Every character 10 px wide: a text fits `maxWidth` whole or is cut to fit, with "…".
const CTX: LayoutContext = {
  width: 200,
  fit: (_style, text, maxWidth = 200) => {
    if (text.length * 10 <= maxWidth) return { text, cut: false, width: text.length * 10 };
    const keep = Math.max(0, Math.floor(maxWidth / 10) - 1);
    return { text: `${text.slice(0, keep)}…`, cut: true, width: (keep + 1) * 10 };
  },
};

const texts = (svg: string) => [...svg.matchAll(/<text[^>]*>(.*?)<\/text>/g)].map((m) => m[1]);

describe("the header", () => {
  test("a title with no name in it is cut at its end, and the wordmark stays whole", () => {
    // 200 px, less the wordmark (70) and a 12 px gap, leaves 118 for the title: ten characters and "…".
    const svg = renderSvg(header(CTX, [{ text: "Languages · past year" }], 200, WORDMARKS.signal).tree);
    expect(texts(svg)).toEqual(["Languages …", "tallied"]);
  });

  test("a title with a name in it cuts only the name, isolated, and keeps the rest whole", () => {
    const title = [{ text: "@" }, { text: "a-very-long-login-name", isolate: true }, { text: " · now" }];
    const svg = renderSvg(header(CTX, title, 200, WORDMARKS.signal).tree);
    // "@" and " · now" take 70 px of the 118: the name gets 48, three characters and "…".
    expect(texts(svg)).toEqual(['@<tspan unicode-bidi="plaintext">a-v…</tspan> · now', "tallied"]);
  });
});

describe("breaking a line in two", () => {
  test("keeps a line that fits whole, breaks at the last separator that leaves the first part whole", () => {
    expect(breakInTwo(CTX, "caption", "short", 200, " ").map((l) => l.text)).toEqual(["short"]);
    // 25 characters is 250 px: "aaa bbb ccc" (110) fits, "aaa bbb ccc ddd" (150) fits, all doesn't.
    expect(breakInTwo(CTX, "caption", "aaa bbb ccc ddd eee fffff", 150, " ").map((l) => l.text)).toEqual([
      "aaa bbb ccc ddd",
      "eee fffff",
    ]);
  });

  test("cuts the second line only when it still doesn't fit", () => {
    // "aaa" fits 50 px whole; "bbbbbbbbbb" (100 px) doesn't, so it's cut.
    const lines = breakInTwo(CTX, "caption", "aaa bbbbbbbbbb", 50, " ");
    expect(lines.map((l) => [l.text, l.cut])).toEqual([
      ["aaa", false],
      ["bbbb…", true],
    ]);
  });

  test("with no break that leaves the first part whole, one line, cut", () => {
    const lines = breakInTwo(CTX, "caption", "supercalifragilistic word", 100, " ");
    expect(lines.map((l) => [l.text, l.cut])).toEqual([["supercali…", true]]);
  });

  test("lists every piece a break may draw", () => {
    expect(wordSplits("a · b · c", " · ")).toEqual(["a · b · c", "a", "b · c", "a · b", "c"]);
  });
});
