import { describe, expect, test } from "bun:test";
import { extractLanguageNames, linguistFile } from "./extract-linguist.ts";

const SAMPLE = `# Comment at the top
---
1C Enterprise:
  type: programming
  extensions:
  - ".bsl"
Cap'n Proto:
  type: programming
  aliases:
  - capnp
"Quoted: Name":
  type: data
`;

describe("extractLanguageNames", () => {
  test("takes the top-level keys only, leaving out aliases, extensions and other fields", () => {
    expect(extractLanguageNames(SAMPLE)).toEqual(["1C Enterprise", "Cap'n Proto", "Quoted: Name"]);
  });

  test("refuses a file whose top level isn't a mapping", () => {
    expect(() => extractLanguageNames("- a\n- b\n")).toThrow(/isn't a mapping/);
  });

  test("refuses a file that doesn't parse", () => {
    expect(() => extractLanguageNames("a: [\n")).toThrow(/didn't parse/);
  });

  test("refuses a language listed twice", () => {
    expect(() => extractLanguageNames("Go:\n  type: programming\nGo:\n  type: programming\n")).toThrow();
  });
});

describe("linguistFile", () => {
  test("records where the names came from", () => {
    const sha = "a".repeat(40);
    expect(
      linguistFile(["Go"], {
        release: "v1.0.0",
        commit: sha,
        languagesBlob: "b".repeat(40),
        licenseBlob: "c".repeat(40),
      }),
    ).toEqual({
      source: `https://github.com/github-linguist/linguist/blob/${sha}/lib/linguist/languages.yml`,
      release: "v1.0.0",
      commit: sha,
      languagesBlob: "b".repeat(40),
      licenseBlob: "c".repeat(40),
      license: "MIT, see LINGUIST-LICENSE",
      names: ["Go"],
    });
  });
});
