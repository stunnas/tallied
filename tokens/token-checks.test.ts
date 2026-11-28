import { describe, expect, test } from "bun:test";
import { aliasTarget, type Json, valueProblems } from "./token-checks.ts";

const color = (hex: string, components: number[], alpha?: number): Json =>
  alpha === undefined ? { colorSpace: "srgb", components, hex } : { colorSpace: "srgb", components, alpha, hex };
const px = (value: number): Json => ({ value, unit: "px" });
const shadow = (overrides: Record<string, Json> = {}): Json => ({
  color: color("#000000", [0, 0, 0], 0.5),
  offsetX: px(0),
  offsetY: px(4),
  blur: px(12),
  spread: px(0),
  ...overrides,
});

describe("valueProblems accepts valid values", () => {
  test.each<[string, Json]>([
    ["color", color("#2f4fe0", [0.1843, 0.3098, 0.8784])],
    ["dimension", px(16)],
    ["dimension", { value: 1, unit: "rem" }],
    ["duration", { value: 120, unit: "ms" }],
    ["cubicBezier", [0.2, 0, 0, 1]],
    ["fontWeight", 700],
    ["fontFamily", "Geist"],
    ["fontFamily", ["Geist", "system-ui", "sans-serif"]],
    ["shadow", shadow()],
    ["fontFamily", "{font.family.sans}"],
  ])("%s %j", (type, value) => {
    expect(valueProblems({ path: "x", type, value })).toEqual([]);
  });
});

describe("valueProblems rejects invalid values", () => {
  test.each<[string, Json]>([
    ["color", color("#2f4fe0", [0, 0, 0])],
    ["color", color("#2F4FE0", [0.1843, 0.3098, 0.8784])],
    ["color", { colorSpace: "display-p3", components: [0, 0, 0], hex: "#000000" }],
    ["color", color("#000000", [0, 0])],
    ["color", color("#000000", [0, 0, 0], 1.5)],
    ["color", "#2f4fe0"],
    ["dimension", { value: 4, unit: "em" }],
    ["dimension", { value: "4", unit: "px" }],
    ["duration", { value: 120, unit: "px" }],
    ["cubicBezier", [2, 0, 0, 1]],
    ["cubicBezier", [0.2, 0, 0]],
    ["cubicBezier", [0.2, 0, "0", 1]],
    ["fontWeight", 0],
    ["fontWeight", "bold"],
    ["fontFamily", ""],
    ["fontFamily", "  "],
    ["fontFamily", []],
    ["fontFamily", ["Geist", ""]],
    ["fontFamily", "font.family.sans}"],
    ["fontFamily", "{font.family.sans"],
    ["shadow", shadow({ color: color("#000000", [0, 0, 0], 1.5) })],
    ["shadow", shadow({ blur: { value: 12, unit: "em" } })],
    ["shadow", shadow({ spread: null })],
    ["gradient", [0, 1]],
  ])("%s %j", (type, value) => {
    expect(valueProblems({ path: "x", type, value }).length).toBeGreaterThan(0);
  });
});

describe("aliasTarget", () => {
  test("returns the path an alias points at", () => {
    expect(aliasTarget("{font.family.sans}")).toBe("font.family.sans");
  });

  test.each<Json>(["{a.b", "a.b}", "{a}{b}", "{}", "a.b", 4, null])("returns undefined for %j", (value) => {
    expect(aliasTarget(value)).toBeUndefined();
  });
});
