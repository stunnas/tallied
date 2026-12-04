// Which changed files are tests, for the test-share metric: a path in a test directory, or a file named the way test
// runners find tests. Only the path is read, never the contents, and a path longer than MAX_CHECKED_PATH isn't a test
// (the git half leaves its lines out anyway).
//
// - Directories: any path segment named test, tests, __tests__, spec, specs, e2e or testing, in any letter case.
// - File names: name.test.ext and name.spec.ext (the JavaScript and TypeScript convention) and name_test.ext (Go, Python,
//   Ruby and others), each with a single extension, so a declaration file such as x.test.d.ts isn't a test; test_*.py
//   (pytest) and *_spec.rb (RSpec); all of these in any letter case. And *Test.* or *Tests.*, with a capital T, for
//   Java, Kotlin, Scala, C#, Swift and PHP.

import { MAX_CHECKED_PATH } from "./paths.ts";

const TEST_DIRECTORIES = new Set(["test", "tests", "__tests__", "spec", "specs", "e2e", "testing"]);

const TEST_FILE_NAMES = [
  /\.(?:test|spec)\.[a-z0-9]+$/i,
  /_test\.[a-z0-9]+$/i,
  /^test_[^/]*\.py$/i,
  /_spec\.rb$/i,
  /(?:Test|Tests)\.(?:java|kt|kts|scala|cs|swift|php)$/,
];

export function isTestPath(path: string): boolean {
  if (path.length > MAX_CHECKED_PATH) return false;
  const segments = path.split("/");
  const name = segments.at(-1) ?? "";
  if (segments.slice(0, -1).some((segment) => TEST_DIRECTORIES.has(segment.toLowerCase()))) return true;
  return TEST_FILE_NAMES.some((pattern) => pattern.test(name));
}
