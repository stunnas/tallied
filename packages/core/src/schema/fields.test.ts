import { describe, expect, test } from "bun:test";
import { Value } from "typebox/value";
import { anonymousLabel, anonymousLabelNumber, GITHUB_LOGIN, MAX_ANONYMOUS_NUMBER, PlainText } from "./fields.ts";

const Label = PlainText(40, "a test label");

// Both ends of every range in HIDDEN, and each single character it lists.
const REFUSED: readonly [string, number][] = [
  ["NUL, the first C0 control", 0x0000],
  ["the last C0 control", 0x001f],
  ["DEL", 0x007f],
  ["U+0085, a C1 line break", 0x0085],
  ["the last C1 control", 0x009f],
  ["the soft hyphen", 0x00ad],
  ["the Arabic letter mark", 0x061c],
  ["the Mongolian vowel separator", 0x180e],
  ["the zero-width space", 0x200b],
  ["the zero-width joiner", 0x200d],
  ["the right-to-left mark", 0x200f],
  ["the line separator", 0x2028],
  ["the paragraph separator", 0x2029],
  ["the right-to-left override", 0x202e],
  ["the word joiner", 0x2060],
  ["a direction isolate", 0x2066],
  ["the pop-directional-isolate mark", 0x2069],
  ["the byte order mark", 0xfeff],
  ["the first tag character", 0xe0000],
  ["the last tag character", 0xe007f],
];

describe("PlainText refuses", () => {
  test.each(REFUSED)("%s, alone or inside text", (_, codePoint) => {
    const char = String.fromCodePoint(codePoint);
    expect(Value.Check(Label, char)).toBe(false);
    expect(Value.Check(Label, `Stu${char}dio`)).toBe(false);
  });

  test.each([
    ["an empty string", ""],
    ["only spaces", "   "],
    ["41 characters", "a".repeat(41)],
  ])("%s", (_, text) => {
    expect(Value.Check(Label, text)).toBe(false);
  });
});

describe("PlainText accepts", () => {
  test.each([
    ["plain text", "Personal"],
    ["accented letters", "Café Ølstue"],
    ["CJK", "個人のプロジェクト"],
    ["an emoji", "Studio 🚀"],
    ["an emoji with a variation selector", "Love ❤\uFE0F"],
    ["exactly 40 characters", "a".repeat(40)],
    ["40 characters where some are emoji, counted as characters not UTF-16 units", "🚀".repeat(40)],
    [
      "the neighbors of every refused range and character",
      "x\u00a0x\u00acx\u00aex\u061bx\u061dx\u180dx\u180fx\u200ax\u2010x\u2027x\u202fx\u205fx\u206ax\ufefex\uff00x\u{dffff}x\u{e0080}x",
    ],
  ])("%s", (_, text) => {
    expect(Value.Check(Label, text)).toBe(true);
  });
});

describe("the anonymous label", () => {
  test("the highest number is all nines, so the label pattern's digit count is exact", () => {
    expect(String(MAX_ANONYMOUS_NUMBER)).toMatch(/^9+$/);
  });

  test.each([1, 7, 999])("reads back the number it was built with (%i)", (n) => {
    expect(anonymousLabelNumber(anonymousLabel(n))).toBe(n);
  });

  test.each([
    "Private project 0",
    "Private project 01",
    "Private project 1000",
    "Private project",
    "private project 1",
  ])("isn't read from %p", (label) => {
    expect(anonymousLabelNumber(label)).toBeUndefined();
  });
});

describe("GITHUB_LOGIN", () => {
  test.each([
    ["octo-cat", true],
    ["a", true],
    ["a".repeat(39), true],
    ["a".repeat(40), false],
    ["-octo", false],
    ["octo-", false],
    ["octo--cat", false],
    ["octo cat", false],
    ["octo_cat", false],
    ["", false],
  ])("%p is a login: %p", (login, expected) => {
    expect(GITHUB_LOGIN.test(login)).toBe(expected);
  });
});
