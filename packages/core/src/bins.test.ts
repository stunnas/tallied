import { describe, expect, test } from "bun:test";
import { binOf, binRanges } from "./bins.ts";

describe("bins", () => {
  test("a value goes in the last bin whose smallest value it reaches", () => {
    expect([0, 9, 10, 49, 50, 1000].map((v) => binOf([0, 10, 50], v))).toEqual([0, 0, 1, 1, 2, 2]);
  });

  test("nothing below the first bin, and nothing for NaN", () => {
    expect(binOf([1, 10], 0)).toBeUndefined();
    expect(binOf([1, 10], Number.NaN)).toBeUndefined();
  });

  test("ranges are whole numbers, both ends included, the last open", () => {
    expect(binRanges([0, 10, 50])).toEqual([
      { from: 0, to: 9 },
      { from: 10, to: 49 },
      { from: 50, to: undefined },
    ]);
  });
});
