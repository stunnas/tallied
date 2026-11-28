import { describe, expect, test } from "bun:test";
import { contrastRatio, luminance } from "./contrast.ts";

describe("luminance", () => {
  test("is 0 for black and 1 for white", () => {
    expect(luminance("#000000")).toBe(0);
    expect(luminance("#ffffff")).toBeCloseTo(1, 10);
  });

  test("accepts upper-case hex", () => {
    expect(luminance("#2F4FE0")).toBe(luminance("#2f4fe0"));
  });

  test.each(["#fff", "2f4fe0", "#2f4fe0ff", "#gggggg", "", "red"])("rejects %p", (bad) => {
    expect(() => luminance(bad)).toThrow("Expected a #rrggbb color");
  });
});

describe("contrastRatio", () => {
  test("is 21 for black on white and 1 for a color on itself", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 10);
    expect(contrastRatio("#2f4fe0", "#2f4fe0")).toBe(1);
  });

  test("doesn't depend on the order of the colors", () => {
    expect(contrastRatio("#ffffff", "#2f4fe0")).toBe(contrastRatio("#2f4fe0", "#ffffff"));
  });

  test("matches a known value: #777777 on white is about 4.48, just under AA", () => {
    expect(contrastRatio("#777777", "#ffffff")).toBeCloseTo(4.48, 2);
  });

  // Pure primaries pin each channel's weight (0.2126, 0.7152, 0.0722) and offset in the hex string.
  test.each([
    ["#ff0000", "#ffffff", 4.0],
    ["#00ff00", "#000000", 15.3],
    ["#0000ff", "#ffffff", 8.59],
  ])("matches known values for primaries: %s against %s is about %d", (a, b, expected) => {
    expect(contrastRatio(a, b)).toBeCloseTo(expected, 1);
  });

  // 10/255 is under the 0.04045 threshold, so this exercises the linear branch: 0.0392 / 12.92 = 0.003035.
  test("uses the linear branch for very dark channels: #0a0a0a on black is about 1.0607", () => {
    expect(contrastRatio("#0a0a0a", "#000000")).toBeCloseTo(1.0607, 4);
  });
});
