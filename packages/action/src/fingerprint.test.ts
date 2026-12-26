import { describe, expect, test } from "bun:test";
import { FINGERPRINT_LENGTH } from "@tallied/core";
import { fingerprinter, MIN_KEY_LENGTH } from "./fingerprint.ts";

const ID = "R_kgDOsecret";

describe("fingerprinter", () => {
  test("gives the same short hex fingerprint for an ID every time, never the ID", () => {
    const fingerprint = fingerprinter("k".repeat(MIN_KEY_LENGTH));
    const one = fingerprint?.(ID);
    expect(one).toMatch(new RegExp(`^[0-9a-f]{${FINGERPRINT_LENGTH}}$`));
    expect(fingerprint?.(ID)).toBe(one);
    expect(fingerprint?.("R_kgDOother1")).not.toBe(one);
    expect(one).not.toContain(ID);
  });

  test("another key gives another fingerprint, so no one without the key can work one out", () => {
    const a = fingerprinter("a".repeat(32))?.(ID);
    const b = fingerprinter("b".repeat(32))?.(ID);
    expect(a).not.toBe(b);
  });

  test("no key, or one too short to keep fingerprints secret, gives none", () => {
    expect(fingerprinter(undefined)).toBeUndefined();
    expect(fingerprinter("")).toBeUndefined();
    expect(fingerprinter(`${"k".repeat(MIN_KEY_LENGTH - 1)}   `)).toBeUndefined();
  });
});
