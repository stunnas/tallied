import { describe, expect, test } from "bun:test";
import {
  checkBlob,
  extractLanguageNames,
  extractLanguages,
  extractVendorPatterns,
  gitBlobSha,
  linguistFile,
  parseArguments,
} from "./extract-linguist.ts";

const SAMPLE = `# Comment at the top
---
1C Enterprise:
  type: programming
  color: "#814CCC"
  extensions:
  - ".bsl"
Cap'n Proto:
  type: programming
  aliases:
  - capnp
"Quoted: Name":
  type: data
  filenames:
  - Quotedfile
`;

describe("extractLanguageNames", () => {
  test("takes the top-level keys only, leaving out aliases, extensions and other fields", () => {
    expect(extractLanguageNames(SAMPLE)).toEqual(["1C Enterprise", "Cap'n Proto", "Quoted: Name"]);
  });

  test("keeps the file's order, even for names that look like numbers", () => {
    expect(extractLanguageNames("Zig:\n  type: data\n'4D':\n  type: data\nAda:\n  type: data\n")).toEqual([
      "Zig",
      "4D",
      "Ada",
    ]);
  });

  test("refuses a name that isn't a valid published language name", () => {
    expect(() => extractLanguageNames('"Bad\\u0007Name":\n  type: data\n')).toThrow(/isn't a valid language name/);
    expect(() => extractLanguageNames("123:\n  type: data\n")).toThrow(/isn't a valid language name/);
  });

  test("refuses a file whose top level isn't a mapping", () => {
    expect(() => extractLanguageNames("- a\n- b\n")).toThrow(/isn't a mapping/);
  });

  test("refuses a file that doesn't parse", () => {
    expect(() => extractLanguageNames("a: [\n")).toThrow(/didn't parse/);
  });

  test("refuses a language listed twice", () => {
    expect(() => extractLanguageNames("Go:\n  type: programming\nGo:\n  type: programming\n")).toThrow(/didn't parse/);
  });
});

describe("extractLanguages", () => {
  test("keeps each language's type, color (lowercased, where it has one), extensions and file names, and no other field", () => {
    expect(extractLanguages(SAMPLE)).toEqual({
      "1C Enterprise": { type: "programming", color: "#814ccc", extensions: [".bsl"], filenames: [] },
      "Cap'n Proto": { type: "programming", extensions: [], filenames: [] },
      "Quoted: Name": { type: "data", extensions: [], filenames: ["Quotedfile"] },
    });
  });

  test.each([
    ["no type", "Go:\n  extensions:\n  - .go\n", /no known type/],
    ["an unknown type", "Go:\n  type: code\n", /no known type/],
    ["an extension without a dot", "Go:\n  type: programming\n  extensions:\n  - go\n", /plain file names/],
    ["an extension with a slash", "Go:\n  type: programming\n  extensions:\n  - .a/b\n", /plain file names/],
    ["a file name with a slash", "Go:\n  type: programming\n  filenames:\n  - a/b\n", /plain file names/],
    ["extensions that aren't a list", "Go:\n  type: programming\n  extensions: .go\n", /plain file names/],
    ["a color that isn't #rrggbb", 'Go:\n  type: programming\n  color: "#0ad"\n', /isn't #rrggbb/],
    ["a color that's a CSS name", "Go:\n  type: programming\n  color: blue\n", /isn't #rrggbb/],
    ["a color that's a number", "Go:\n  type: programming\n  color: 123\n", /isn't #rrggbb/],
  ])("refuses a language with %s", (_, yaml, error) => {
    expect(() => extractLanguages(yaml)).toThrow(error);
  });
});

describe("extractLanguages' groups", () => {
  const yaml = (extra: string) => `TypeScript:\n  type: programming\nTSX:\n  type: programming\n${extra}`;

  test("keeps a language's group, and drops one that names the language itself", () => {
    const languages = extractLanguages(yaml("  group: TypeScript\nCairo:\n  type: programming\n  group: Cairo\n"));
    expect(languages.TSX?.group).toBe("TypeScript");
    expect(languages.TypeScript?.group).toBeUndefined();
    expect("group" in (languages.Cairo ?? {})).toBe(false);
  });

  test("accepts a group named before the language it groups is listed", () => {
    const languages = extractLanguages(
      "TSX:\n  type: programming\n  group: TypeScript\nTypeScript:\n  type: programming\n",
    );
    expect(languages.TSX?.group).toBe("TypeScript");
  });

  test("refuses a group that isn't on the list, that has a group itself, or that isn't a valid name", () => {
    expect(() => extractLanguages(yaml("  group: Nowhere\n"))).toThrow(
      "groups TSX under Nowhere, which isn't on the list",
    );
    expect(() => extractLanguages(yaml("  group: TypeScript\nTSX Lite:\n  type: programming\n  group: TSX\n"))).toThrow(
      "groups TSX Lite under TSX, which has a group itself",
    );
    expect(() => extractLanguages(yaml("  group: 7\n"))).toThrow("gives TSX a group that isn't a valid language name");
  });

  test("linguistFile writes a group only where there is one", () => {
    const file = linguistFile(extractLanguages(yaml("  group: TypeScript\n")), [], {
      release: "v1.0.0",
      commit: "a".repeat(40),
      languagesBlob: "b".repeat(40),
      vendorBlob: "c".repeat(40),
      licenseBlob: "d".repeat(40),
    });
    expect(file.files.TSX?.group).toBe("TypeScript");
    expect("group" in (file.files.TypeScript ?? {})).toBe(false);
  });
});

describe("extractVendorPatterns", () => {
  test("keeps the patterns in file order, including Ruby's escaped hyphen", () => {
    expect(extractVendorPatterns("# c\n- (^|/)vendor/\n- (^|/)jquery\\-\\d\\.js$\n")).toEqual([
      "(^|/)vendor/",
      "(^|/)jquery\\-\\d\\.js$",
    ]);
  });

  test.each([
    ["a mapping", "a: b\n", /isn't a list/],
    ["an empty entry", "- ''\n", /isn't a pattern/],
    ["an entry that isn't a string", "- {a: b}\n", /isn't a pattern/],
    ["a pattern JavaScript can't compile", "- '(unclosed'\n", /valid JavaScript regular expression/],
  ])("refuses %s", (_, yaml, error) => {
    expect(() => extractVendorPatterns(yaml)).toThrow(error);
  });
});

describe("linguistFile", () => {
  test("records where the data came from, and leaves out empty lists", () => {
    const sha = "a".repeat(40);
    expect(
      linguistFile(
        {
          Go: { type: "programming", color: "#00add8", extensions: [".go"], filenames: ["go.work"] },
          Text: { type: "prose", extensions: [], filenames: [] },
        },
        ["(^|/)vendor/"],
        {
          release: "v1.0.0",
          commit: sha,
          languagesBlob: "b".repeat(40),
          vendorBlob: "d".repeat(40),
          licenseBlob: "c".repeat(40),
        },
      ),
    ).toEqual({
      source: `https://github.com/github-linguist/linguist/tree/${sha}/lib/linguist`,
      release: "v1.0.0",
      commit: sha,
      languagesBlob: "b".repeat(40),
      vendorBlob: "d".repeat(40),
      licenseBlob: "c".repeat(40),
      license: "MIT, see LINGUIST-LICENSE",
      names: ["Go", "Text"],
      files: {
        Go: { type: "programming", color: "#00add8", extensions: [".go"], filenames: ["go.work"] },
        Text: { type: "prose" },
      },
      vendored: ["(^|/)vendor/"],
    });
  });
});

describe("gitBlobSha", () => {
  test("gives what git hash-object gives", () => {
    // git hash-object of a file holding "hello\n".
    expect(gitBlobSha(Buffer.from("hello\n"))).toBe("ce013625030ba8dba906f756967f9e9ca394464a");
  });
});

describe("checkBlob", () => {
  const hello = Buffer.from("hello\n");
  test("accepts the file the blob SHA names", () => {
    expect(checkBlob(hello, "ce013625030ba8dba906f756967f9e9ca394464a", "vendor.yml")).toBeUndefined();
  });

  test("refuses any other file, naming it", () => {
    expect(checkBlob(hello, "a".repeat(40), "vendor.yml")).toMatch(/vendor\.yml isn't the blob given/);
    expect(checkBlob(Buffer.from("hello\r\n"), "ce013625030ba8dba906f756967f9e9ca394464a", "x")).toMatch(
      /isn't the blob given/,
    );
  });
});

describe("parseArguments", () => {
  const sha = "a".repeat(40);
  test("accepts two paths, a release and four full SHAs", () => {
    const parsed = parseArguments(["l.yml", "v.yml", "v9.7.0", sha, sha, sha, sha]);
    expect(parsed?.languagesPath).toBe("l.yml");
    expect(parsed?.vendorPath).toBe("v.yml");
    expect(parsed?.source.release).toBe("v9.7.0");
  });

  test.each([
    ["a missing argument", ["l.yml", "v.yml", "v9.7.0", sha, sha, sha]],
    ["a release that isn't vX.Y.Z", ["l.yml", "v.yml", "latest", sha, sha, sha, sha]],
    ["a short commit", ["l.yml", "v.yml", "v9.7.0", "abc123", sha, sha, sha]],
    ["an uppercase commit", ["l.yml", "v.yml", "v9.7.0", "A".repeat(40), sha, sha, sha]],
    ["a short languages blob", ["l.yml", "v.yml", "v9.7.0", sha, "abc123", sha, sha]],
    ["a short vendor blob", ["l.yml", "v.yml", "v9.7.0", sha, sha, "abc123", sha]],
    ["a short license blob", ["l.yml", "v.yml", "v9.7.0", sha, sha, sha, "abc123"]],
    ["an uppercase vendor blob", ["l.yml", "v.yml", "v9.7.0", sha, sha, "A".repeat(40), sha]],
    ["an uppercase languages blob", ["l.yml", "v.yml", "v9.7.0", sha, "A".repeat(40), sha, sha]],
    ["an uppercase license blob", ["l.yml", "v.yml", "v9.7.0", sha, sha, sha, "A".repeat(40)]],
  ])("refuses %s", (_, args) => {
    expect(parseArguments(args)).toBeUndefined();
  });
});
