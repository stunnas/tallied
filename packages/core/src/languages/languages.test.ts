import { describe, expect, test } from "bun:test";
import { Value } from "typebox/value";
import { PlainText } from "../schema/fields.ts";
import { isKnownLanguage, OTHER_LANGUAGE, publishedLanguage } from "./languages.ts";
import linguist from "./linguist-languages.json" with { type: "json" };

describe("the pinned Linguist list", () => {
  test("is pinned to one release and commit", () => {
    expect(linguist.release).toBe("v9.7.0");
    expect(linguist.commit).toMatch(/^[0-9a-f]{40}$/);
    expect(linguist.source).toContain(linguist.commit);
  });

  test("holds 833 distinct names, each one a valid published language name", () => {
    const name = PlainText(100, "a language name");
    expect(linguist.names).toHaveLength(833);
    expect(new Set(linguist.names).size).toBe(linguist.names.length);
    for (const n of linguist.names) expect(Value.Check(name, n)).toBe(true);
  });

  test("doesn't list Other, so Other is only ever Tallied's own bucket", () => {
    expect(isKnownLanguage(OTHER_LANGUAGE)).toBe(false);
  });
});

describe("publishedLanguage", () => {
  test.each(["TypeScript", "C", "Go", "Cap'n Proto", "1C Enterprise", "Jupyter Notebook"])("keeps %p", (name) => {
    expect(publishedLanguage(name)).toBe(name);
  });

  test.each([
    ["a client-named extension", "AcmeScript"],
    ["a known name in another case", "typescript"],
    ["a known name with extra space", "TypeScript "],
    ["an empty name", ""],
    ["a name that looks like a repo", "acme/alpha"],
  ])("turns %s into Other", (_, name) => {
    expect(publishedLanguage(name)).toBe(OTHER_LANGUAGE);
  });
});
