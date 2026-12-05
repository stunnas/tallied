import { describe, expect, test } from "bun:test";
import type { LayoutContext } from "../../card/render.tsx";
import { renderSvg } from "../../jsx/render.ts";
import { header, WORDMARKS } from "./blocks.tsx";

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
    const title = [{ text: "@" }, { text: "a-very-long-login-name", isolate: true }, { text: " · past year" }];
    const svg = renderSvg(header(CTX, title, 200, WORDMARKS.signal).tree);
    // "@" and " · past year" take 130 px; the name gets what's left of 118, which is nothing but "…".
    expect(texts(svg)[0]).toBe('@<tspan unicode-bidi="plaintext">…</tspan> · past year');
  });
});
