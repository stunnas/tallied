import { describe, expect, test } from "bun:test";
import { onceBySha256 } from "./studio-cache.ts";

const A = "a".repeat(64);
const B = "b".repeat(64);

describe("onceBySha256", () => {
  test("loads each SHA-256 once, and keeps it", async () => {
    const asked: string[] = [];
    const get = onceBySha256(async (sha256) => {
      asked.push(sha256);
      return sha256.length;
    });
    expect(await Promise.all([get(A), get(A), get(B)])).toEqual([64, 64, 64]);
    expect(asked).toEqual([A, B]);
  });

  test("forgets a failed load, so the next call loads again", async () => {
    let fail = true;
    let calls = 0;
    const get = onceBySha256(async () => {
      calls++;
      if (fail) throw new Error("offline");
      return "ok";
    });
    await expect(get(A)).rejects.toThrow("offline");
    fail = false;
    expect(await get(A)).toBe("ok");
    expect(await get(A)).toBe("ok");
    expect(calls).toBe(2);
  });

  test("refuses a key that isn't a SHA-256 without loading", async () => {
    let calls = 0;
    const get = onceBySha256(async () => ++calls);
    for (const key of ["", "../x", "A".repeat(64), `${A}0`]) await expect(get(key)).rejects.toThrow("isn't a SHA-256");
    expect(calls).toBe(0);
  });
});
