import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { Value } from "typebox/value";
import { PlainText } from "../schema/fields.ts";
import { gitBlobSha } from "./extract-linguist.ts";
import { isKnownLanguage, isPublishableLanguage, OTHER_LANGUAGE, publishedLanguage } from "./languages.ts";
import linguist from "./linguist-languages.json" with { type: "json" };

describe("the pinned Linguist list", () => {
  test("is pinned to one release and commit, with the blob of each source file", () => {
    expect(linguist.release).toBe("v9.7.0");
    expect(linguist.commit).toBe("e0c78d62c42abae6122235d8e68a7aa43eef89da");
    expect(linguist.source).toContain(linguist.commit);
    expect(linguist.languagesBlob).toBe("5b18d2c97bf5cf6b102eac651e50f1b9bdc793dd");
    expect(linguist.licenseBlob).toBe("acc8e6f251b65ba4ec1fbe79d5334cb06fc3334c");
  });

  test("LINGUIST-LICENSE is the file the license blob names", () => {
    expect(gitBlobSha(readFileSync(new URL("./LINGUIST-LICENSE", import.meta.url)))).toBe(linguist.licenseBlob);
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

describe("isPublishableLanguage", () => {
  test("is true for a Linguist name and for Other, and false for anything else", () => {
    expect(isPublishableLanguage("TypeScript")).toBe(true);
    expect(isPublishableLanguage(OTHER_LANGUAGE)).toBe(true);
    expect(isPublishableLanguage("AcmeScript")).toBe(false);
  });
});
