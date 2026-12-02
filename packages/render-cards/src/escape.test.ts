import { describe, expect, test } from "bun:test";
import { escapeAttribute, escapeText, isXmlChar } from "./escape.ts";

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

describe("isXmlChar", () => {
  test.each([
    [0x08, false],
    [0x09, true],
    [0x0d, true],
    [0x1f, false],
    [0x20, true],
    [0xd7ff, true],
    [0xd800, false],
    [0xdfff, false],
    [0xe000, true],
    [0xfffd, true],
    [0xfffe, false],
    [0x10000, true],
    [0x10ffff, true],
    [0x110000, false],
  ])("U+%s is %p", (code, expected) => {
    expect(isXmlChar(code)).toBe(expected);
  });
});
