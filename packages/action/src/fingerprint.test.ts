import { describe, expect, test } from "bun:test";
import { FINGERPRINT_LENGTH } from "@tallied/core";
import { fingerprinter, MIN_KEY_LENGTH } from "./fingerprint.ts";

const ID = "R_kgDOsecret";
const KEY = "a long random-looking key for the tests, 0123456789";

describe("fingerprinter", () => {
  test("gives the same short hex fingerprint for a group and an ID every time, never the ID", () => {
    const fingerprint = fingerprinter(KEY);
    const one = fingerprint?.("Client", ID);
    expect(one).toMatch(new RegExp(`^[0-9a-f]{${FINGERPRINT_LENGTH}}$`));
    expect(fingerprint?.("Client", ID)).toBe(one);
    expect(fingerprint?.("Client", "R_kgDOother1")).not.toBe(one);
    expect(one).not.toContain(ID);
  });

  test("another group showing the same repo gets another fingerprint, so the two can't be linked", () => {
    const fingerprint = fingerprinter(KEY);
    expect(fingerprint?.("Studio", ID)).not.toBe(fingerprint?.("Client", ID));
  });

  test("another key gives another fingerprint, so no one without the key can work one out", () => {
    expect(fingerprinter(`${KEY}!`)?.("Client", ID)).not.toBe(fingerprinter(KEY)?.("Client", ID));
  });

  test("no key, a short one, or one character over and over gives none", () => {
    expect(fingerprinter(undefined)).toBeUndefined();
    expect(fingerprinter("")).toBeUndefined();
    expect(fingerprinter("ab".repeat(MIN_KEY_LENGTH / 2 - 1))).toBeUndefined();
    expect(fingerprinter("ab".repeat(MIN_KEY_LENGTH / 2))).toBeDefined();
    expect(fingerprinter("k".repeat(MIN_KEY_LENGTH * 2))).toBeUndefined();
    expect(fingerprinter(" ".repeat(MIN_KEY_LENGTH * 2))).toBeUndefined();
    // The spaces around a key count for nothing, in the checks or the hash.
    expect(fingerprinter(`${KEY}\n`)?.("Client", ID)).toBe(fingerprinter(KEY)?.("Client", ID));
    expect(fingerprinter(`ab${" ".repeat(MIN_KEY_LENGTH)}`)).toBeUndefined();
  });
});
