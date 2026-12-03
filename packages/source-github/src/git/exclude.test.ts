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
    ["src/a?.ts", "src/a/.ts", false],
    ["/*.md", "README.md", true],
    ["/*.md", "docs/a.md", false],
    ["docs/", "docs", false],
    ["docs/**", "docs", false],
    ["**/test/**", "src/test", false],
    ["**/test/**", "src/test/a.ts", true],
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
    ["src/a**b.ts", "src/axyzb.ts", true],
    ["src/a**b.ts", "src/a/b.ts", false],
    ["**/test/**/*.snap", "pkg/test/unit/deep/x.snap", true],
    ["**/test/**/*.snap", "pkg/tests/x.snap", false],
    ["**", "anything/at/all.ts", true],
  ])("%p on %p gives %p", (glob, path, expected) => {
    expect(compileExclude([glob])(path)).toBe(expected);
  });

  test("matches quickly however many stars a glob has, on names built to make backtracking slow", () => {
    const started = performance.now();
    const many = compileExclude(["*-*-*-*-*-*-*.ts", "**/**/**/**/*.x", "a*a*a*a*a*a*a*a*b"]);
    expect(many("-".repeat(1000))).toBe(false);
    expect(many(`${"a/".repeat(500)}y`)).toBe(false);
    expect(many("a".repeat(1000))).toBe(false);
    expect(performance.now() - started).toBeLessThan(500);
  });

  test("matches when any glob does, and nothing with no globs", () => {
    expect(compileExclude(["*.md", "dist/**"])("dist/app.js")).toBe(true);
    expect(compileExclude([])("anything.ts")).toBe(false);
  });
});
