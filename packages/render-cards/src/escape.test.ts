import { describe, expect, test } from "bun:test";
import { escapeAttribute, escapeText, hasNonXmlCharacter } from "./escape.ts";

describe("escapeText", () => {
  test("escapes the characters that start markup", () => {
    expect(escapeText(`<script>&"'`)).toBe(`&lt;script&gt;&amp;"'`);
  });

  test("escapes an existing entity again, so it shows as written", () => {
    expect(escapeText("&lt;")).toBe("&amp;lt;");
  });

  test("keeps a carriage return as a reference, since XML would turn it into a line feed", () => {
    expect(escapeText("a\rb\nc\td")).toBe("a&#13;b\nc\td");
  });

  test.each([
    ["NUL", "\u0000"],
    ["a C0 control", "\u001b"],
    ["U+FFFE", "￾"],
    ["U+FFFF", "￿"],
    ["an unpaired high surrogate", "\ud800"],
    ["an unpaired low surrogate", "\udc00"],
  ])("replaces %s, which XML can't hold", (_, c) => {
    expect(escapeText(`a${c}b`)).toBe("a�b");
    expect(escapeAttribute(`a${c}b`)).toBe("a�b");
  });

  test("keeps paired surrogates (characters outside the BMP)", () => {
    expect(escapeText("a\u{1f600}b")).toBe("a\u{1f600}b");
  });
});

describe("escapeAttribute", () => {
  test("escapes both quotes, tabs and line breaks too", () => {
    expect(escapeAttribute(`"x' onload="y\t\n\r`)).toBe("&quot;x&apos; onload=&quot;y&#9;&#10;&#13;");
  });
});

describe("hasNonXmlCharacter", () => {
  test("finds a character XML can't hold, and nothing in plain text", () => {
    expect(hasNonXmlCharacter("plain\ttext\n")).toBe(false);
    expect(hasNonXmlCharacter("bad\u0001")).toBe(true);
    // A second call isn't thrown off by the global pattern's last position.
    expect(hasNonXmlCharacter("bad\u0001")).toBe(true);
  });
});
