import { describe, expect, test } from "bun:test";
import { compileExclude } from "./exclude.ts";

describe("compileExclude", () => {
  test.each([
    ["docs/**", "docs/guide.md", true],
    ["docs/**", "docs/a/b/c.md", true],
    ["docs/**", "src/docs/guide.md", false],
    ["**/docs/**", "src/docs/guide.md", true],
    ["docs/**/x.md", "docs/x.md", true],
    ["src/*.ts", "src/a.ts", true],
    ["src/*.ts", "src/a/b.ts", false],
    ["*.snap", "tests/__snapshots__/a.snap", true],
    ["*.snap", "a.snapshot", false],
    ["a?.ts", "ab.ts", true],
    ["a?.ts", "a/.ts", false],
    ["file.min.js", "lib/file.min.js", true],
    ["file.min.js", "lib/fileXminXjs", false],
    ["Docs/**", "docs/guide.md", false],
    ["generated (old)/**", "generated (old)/a.ts", true],
    ["/dist/**", "dist/app.js", true],
    ["/dist/**", "src/dist/app.js", false],
    ["docs/", "docs/a/b.md", true],
    ["docs/", "src/docs/b.md", false],
    ["{a,b}.ts", "a.ts", false],
    ["[ab].ts", "a.ts", false],
  ])("%p on %p gives %p", (glob, path, expected) => {
    expect(compileExclude([glob])(path)).toBe(expected);
  });

  test("matches when any glob does, and nothing with no globs", () => {
    expect(compileExclude(["*.md", "dist/**"])("dist/app.js")).toBe(true);
    expect(compileExclude([])("anything.ts")).toBe(false);
  });
});
