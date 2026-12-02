import { describe, expect, test } from "bun:test";
import {
  checkLanguagesBlob,
  extractLanguageNames,
  gitBlobSha,
  linguistFile,
  parseArguments,
} from "./extract-linguist.ts";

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

  test("keeps the file's order, even for names that look like numbers", () => {
    expect(extractLanguageNames("Zig:\n  a: 1\n'4D':\n  a: 1\nAda:\n  a: 1\n")).toEqual(["Zig", "4D", "Ada"]);
  });

  test("refuses a name that isn't a valid published language name", () => {
    expect(() => extractLanguageNames('"Bad\\u0007Name":\n  a: 1\n')).toThrow(/isn't a valid language name/);
    expect(() => extractLanguageNames("123:\n  a: 1\n")).toThrow(/isn't a valid language name/);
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

describe("gitBlobSha", () => {
  test("gives what git hash-object gives", () => {
    // git hash-object of a file holding "hello\n".
    expect(gitBlobSha(Buffer.from("hello\n"))).toBe("ce013625030ba8dba906f756967f9e9ca394464a");
  });
});

describe("checkLanguagesBlob", () => {
  const hello = Buffer.from("hello\n");
  test("accepts the file the blob SHA names", () => {
    expect(checkLanguagesBlob(hello, "ce013625030ba8dba906f756967f9e9ca394464a")).toBeUndefined();
  });

  test("refuses any other file", () => {
    expect(checkLanguagesBlob(hello, "a".repeat(40))).toMatch(/isn't the blob given/);
    expect(checkLanguagesBlob(Buffer.from("hello\r\n"), "ce013625030ba8dba906f756967f9e9ca394464a")).toMatch(
      /isn't the blob given/,
    );
  });
});

describe("parseArguments", () => {
  const sha = "a".repeat(40);
  test("accepts a path, a release and three full SHAs", () => {
    expect(parseArguments(["l.yml", "v9.7.0", sha, sha, sha])?.source.release).toBe("v9.7.0");
  });

  test.each([
    ["a missing argument", ["l.yml", "v9.7.0", sha, sha]],
    ["a release that isn't vX.Y.Z", ["l.yml", "latest", sha, sha, sha]],
    ["a short SHA", ["l.yml", "v9.7.0", "abc123", sha, sha]],
    ["an uppercase SHA", ["l.yml", "v9.7.0", "A".repeat(40), sha, sha]],
    ["a short languages blob", ["l.yml", "v9.7.0", sha, "abc123", sha]],
    ["a short license blob", ["l.yml", "v9.7.0", sha, sha, "abc123"]],
    ["an uppercase languages blob", ["l.yml", "v9.7.0", sha, "A".repeat(40), sha]],
    ["an uppercase license blob", ["l.yml", "v9.7.0", sha, sha, "A".repeat(40)]],
  ])("refuses %s", (_, args) => {
    expect(parseArguments(args)).toBeUndefined();
  });
});
