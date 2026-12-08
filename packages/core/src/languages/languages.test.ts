import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { Value } from "typebox/value";
import { LanguageName } from "../schema/fields.ts";
import { gitBlobSha } from "./extract-linguist.ts";
import {
  countedLanguage,
  EXTENSION_OVERRIDES,
  isKnownLanguage,
  isPublishableLanguage,
  languageColor,
  languageOfPath,
  OTHER_LANGUAGE,
  publishedLanguage,
} from "./languages.ts";
import linguist from "./linguist-languages.json" with { type: "json" };

describe("the pinned Linguist list", () => {
  test("is pinned to one release and commit, with the blob of each source file", () => {
    expect(linguist.release).toBe("v9.7.0");
    expect(linguist.commit).toBe("e0c78d62c42abae6122235d8e68a7aa43eef89da");
    expect(linguist.source).toContain(linguist.commit);
    expect(linguist.languagesBlob).toBe("5b18d2c97bf5cf6b102eac651e50f1b9bdc793dd");
    expect(linguist.vendorBlob).toBe("bf553e58dfd62e6a0d13172a384000f6ee05d6ec");
    expect(linguist.licenseBlob).toBe("acc8e6f251b65ba4ec1fbe79d5334cb06fc3334c");
  });

  test("LINGUIST-LICENSE is the file the license blob names", () => {
    expect(gitBlobSha(readFileSync(new URL("./LINGUIST-LICENSE", import.meta.url)))).toBe(linguist.licenseBlob);
  });

  test("holds 833 distinct names, each one a valid published language name", () => {
    expect(linguist.names).toHaveLength(833);
    expect(new Set(linguist.names).size).toBe(linguist.names.length);
    for (const name of linguist.names) expect(Value.Check(LanguageName, name)).toBe(true);
  });

  test("gives every name a type, and holds 168 vendor patterns that compile", () => {
    expect(Object.keys(linguist.files)).toEqual(linguist.names);
    expect(linguist.vendored).toHaveLength(168);
    for (const pattern of linguist.vendored) expect(() => new RegExp(pattern)).not.toThrow();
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

describe("countedLanguage", () => {
  test("folds a language into its Linguist group, and leaves any other name as it is", () => {
    expect(countedLanguage("TSX")).toBe("TypeScript");
    expect(countedLanguage("JSON with Comments")).toBe("JSON");
    expect(countedLanguage("TypeScript")).toBe("TypeScript");
    // A language with no group counts as itself (a self-group is dropped at extraction: extract-linguist.test.ts).
    expect(countedLanguage("Cairo")).toBe("Cairo");
    expect(countedLanguage("AcmeScript")).toBe("AcmeScript");
  });

  test("the file holds 82 groups, each naming a language on the list that has no group itself", () => {
    const files = linguist.files as Record<string, { group?: string }>;
    const grouped = Object.entries(files).filter(([, entry]) => entry.group !== undefined);
    expect(grouped).toHaveLength(82);
    for (const [name, entry] of grouped) {
      expect(entry.group).not.toBe(name);
      expect(linguist.names).toContain(entry.group as string);
      expect(files[entry.group as string]?.group).toBeUndefined();
    }
  });
});

describe("languageOfPath", () => {
  test.each([
    ["src/app.ts", "TypeScript"],
    // TSX is in Linguist's TypeScript group, so it counts as TypeScript, as GitHub counts it.
    ["src/App.TSX", "TypeScript"],
    ["tsconfig.jsonc", "JSON"],
    // Folded through the file-name lookup: APKBUILD is Alpine Abuild, in Linguist's Shell group.
    ["pkg/APKBUILD", "Shell"],
    ["lib/main.go", "Go"],
    ["src/lib.rs", "Rust"],
    ["docs/guide.md", "Markdown"],
    ["include/x.h", "C"],
    ["ios/View.m", "Objective-C"],
    ["config/app.yaml", "YAML"],
    ["db/schema.sql", "SQL"],
    ["notes.txt", "Text"],
    ["web/index.html", "HTML"],
    ["Makefile", "Makefile"],
    ["build/Dockerfile", "Dockerfile"],
    ["types/index.d.ts", "TypeScript"],
    // The longest extension first: Blade lists .blade.php, PHP lists .php.
    ["resources/views/home.blade.php", "Blade"],
    // A file name before an extension: CMake lists CMakeLists.txt, and .txt alone would be Text.
    ["CMakeLists.txt", "CMake"],
    [".gitignore", "Ignore List"],
    // The first-extension rule alone: both are programming, and AGS Script comes first in Linguist's order.
    ["scripts/a.ash", "KoLmafia ASH"],
    // The type rule alone: neither lists .yy first, and Yacc (programming) beats JSON (data), which comes first.
    ["grammar.yy", "Yacc"],
    // Linguist's order alone: neither lists .hh first, both are programming, and C++ comes before Hack.
    ["src/a.hh", "C++"],
    ["setup.cfg", "INI"],
    ["build.sc", "Scala"],
    [".github/workflows/ci.yml", "YAML"],
  ])("puts %p in %p", (path, language) => {
    expect(languageOfPath(path)).toBe(language);
  });

  test.each([
    ["a file with no extension Linguist knows", "data/blob.acmescript"],
    ["a file with no extension", "LICENSE-NOTES"],
    ["a dotfile Linguist doesn't name", "src/.acmerc"],
    ["a dotfile named like an extension, which is a name", "src/.sql"],
    ["an empty path", ""],
  ])("gives Other for %s", (_, path) => {
    expect(languageOfPath(path)).toBe(OTHER_LANGUAGE);
  });

  test("only ever gives a publishable name", () => {
    for (const path of ["a.ts", "a.xyz", "Makefile", "a.inc", "a.m", "a.pl"]) {
      expect(isPublishableLanguage(languageOfPath(path))).toBe(true);
    }
  });

  test("each override is a Linguist language that lists its extension", () => {
    const files = linguist.files as Record<string, { extensions?: string[] }>;
    for (const [extension, language] of Object.entries(EXTENSION_OVERRIDES)) {
      expect(files[language]?.extensions?.map((e) => e.toLowerCase())).toContain(extension);
    }
  });
});

describe("languageColor", () => {
  test("gives GitHub's color for a language that has one, and none for one without, an unknown name, or Other", () => {
    expect(languageColor("Rust")).toBe("#dea584");
    expect(languageColor("Go")).toBe("#00add8");
    const colorless = linguist.names.find(
      (name) => (linguist.files as Record<string, { color?: string }>)[name]?.color === undefined,
    );
    expect(colorless).toBeDefined();
    expect(languageColor(colorless ?? "")).toBeUndefined();
    expect(languageColor("rust")).toBeUndefined();
    expect(languageColor("Other")).toBeUndefined();
  });

  test("every color on the list is lowercase #rrggbb", () => {
    for (const entry of Object.values(linguist.files as Record<string, { color?: string }>)) {
      if (entry.color !== undefined) expect(entry.color).toMatch(/^#[0-9a-f]{6}$/);
    }
  });
});

test("every language name a card can show is printable ASCII, as the dashboard's Card studio relies on", () => {
  // The studio draws cards with no downloaded fonts for other scripts (README, "The dashboard"), since the only text
  // its cards show is these names, repo names and logins (ASCII by schema) and Tallied's own words. A Linguist update
  // bringing in a name in another script must change that first.
  const outside = [...linguist.names, OTHER_LANGUAGE].filter((name) => !/^[\x20-\x7e]+$/.test(name));
  expect(outside).toEqual([]);
});
