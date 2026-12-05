import { describe, expect, test } from "bun:test";
import { compact, percent } from "./words.ts";

describe("compact counts", () => {
  test.each([
    [0, "0"],
    [999, "999"],
    [1000, "1k"],
    [84_200, "84.2k"],
    [999_949, "999.9k"],
    [999_960, "1M"],
    [1_250_000, "1.3M"],
  ])("%d is %s", (n, short) => {
    expect(compact(n)).toBe(short);
  });
});

describe("percents", () => {
  test.each([
    [0, "0%"],
    [0.004, "<1%"],
    [0.005, "1%"],
    [0.456, "46%"],
    [1, "100%"],
  ])("%d is %s", (share, text) => {
    expect(percent(share)).toBe(text);
  });
});
