import { describe, expect, test } from "bun:test";
import { MAX_CHECKED_PATH } from "./paths.ts";
import { isTestPath } from "./test-paths.ts";

describe("isTestPath", () => {
  test.each([
    "test/app.ts",
    "tests/unit/app.py",
    "src/__tests__/app.tsx",
    "spec/models/user_spec.rb",
    "packages/core/Tests/Thing.cs",
    "e2e/login.ts",
    "src/app.test.ts",
    "src/app.spec.js",
    "pkg/server_test.go",
    "test_app.py",
    "lib/test_helpers_test.rb",
    "app/models/user_spec.rb",
    "src/main/java/FooTest.java",
    "Sources/BarTests.swift",
    "specs/thing.ts",
    "testing/fixtures.go",
    "src/App.TEST.ts",
  ])("counts %p as a test", (path) => {
    expect(isTestPath(path)).toBe(true);
  });

  test.each([
    "src/app.ts",
    "src/testing-library.ts",
    "src/attest.ts",
    "src/contest/rules.ts",
    "docs/testing.md",
    "src/Latest.java",
    "src/manifest.json",
    "test_app.ts",
    "src/test.ts",
    "conftest.py",
    "testdata/input.json",
    "fixtures/user.json",
    "__mocks__/fs.ts",
    // A declaration file, even one named like a test.
    "src/types.test.d.ts",
  ])("doesn't count %p", (path) => {
    expect(isTestPath(path)).toBe(false);
  });

  test("counts a path exactly at the length limit, and leaves out one longer", () => {
    const atLimit = `tests/${"a".repeat(MAX_CHECKED_PATH - "tests/".length - ".ts".length)}.ts`;
    expect(atLimit).toHaveLength(MAX_CHECKED_PATH);
    expect(isTestPath(atLimit)).toBe(true);
  });

  test("leaves out a path too long to check", () => {
    expect(isTestPath(`tests/${"a/".repeat(MAX_CHECKED_PATH)}x.ts`)).toBe(false);
  });
});
