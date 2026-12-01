import { describe, expect, test } from "bun:test";
import { checkVersion, SCHEMA_VERSION } from "./version.ts";

describe("checkVersion before 1.0.0", () => {
  test("the build's own version is current", () => {
    expect(checkVersion(SCHEMA_VERSION)).toEqual({ kind: "current" });
  });

  test("a different patch is current: patches never change a file's shape", () => {
    expect(checkVersion("0.1.7", "0.1.0")).toEqual({ kind: "current" });
    expect(checkVersion("0.1.0", "0.1.7")).toEqual({ kind: "current" });
  });

  test("a different minor version breaks, in either direction", () => {
    expect(checkVersion("0.2.0", "0.1.0")).toEqual({ kind: "newer", found: "0.2.0" });
    expect(checkVersion("0.1.0", "0.2.0")).toEqual({ kind: "older", found: "0.1.0" });
  });

  test("1.0.0 is newer than any 0.x", () => {
    expect(checkVersion("1.0.0", "0.9.0")).toEqual({ kind: "newer", found: "1.0.0" });
  });
});

describe("checkVersion from 1.0.0", () => {
  test("an older minor in the same major is current: minor versions only add", () => {
    expect(checkVersion("1.1.0", "1.2.0")).toEqual({ kind: "current" });
  });

  test("a newer minor or major is refused", () => {
    expect(checkVersion("1.3.0", "1.2.0")).toEqual({ kind: "newer", found: "1.3.0" });
    expect(checkVersion("2.0.0", "1.2.0")).toEqual({ kind: "newer", found: "2.0.0" });
  });

  test("an older major needs a migration", () => {
    expect(checkVersion("0.9.0", "1.2.0")).toEqual({ kind: "older", found: "0.9.0" });
  });
});

describe("checkVersion on bad input", () => {
  test.each([undefined, null, 1, "", "1", "1.0", "v1.0.0", "01.0.0", "1.0.0-beta", " 1.0.0", "1.0.0\n", "10000.0.0"])(
    "%p is invalid",
    (found) => {
      expect(checkVersion(found)).toEqual({ kind: "invalid" });
    },
  );

  test("an invalid build version is a bug, so it throws", () => {
    expect(() => checkVersion("0.1.0", "one")).toThrow("schema version is invalid");
  });
});
