import { describe, expect, test } from "bun:test";
import { contrastRatio } from "./contrast.ts";
import tokens from "./tallied.tokens.json";

// The token file is read as plain JSON here, so these tests check its shape for themselves instead of trusting a type.
type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
type Group = { [key: string]: Json };
type Color = { colorSpace: string; components: number[]; alpha?: number; hex: string };

const file = tokens as unknown as Group;

const PRESETS = [
  "signal",
  "instrument",
  "ledger",
  "monochrome",
  "high-contrast",
  "matrix",
  "synthwave",
  "sunrise",
  "deep-sea",
  "forest",
  "bubblegum",
  "ember",
];
const MODES = ["light", "dark"] as const;
const ROLES = [
  "surface.page",
  "surface.card",
  "border.subtle",
  "text.default",
  "text.muted",
  "accent",
  "accent-soft",
  "accent-ink",
  "play",
  "chart.1",
  "chart.2",
  "chart.3",
  "chart.4",
  "chart.5",
];
// Text pairs must reach WCAG AA for body text; marks (the playful layer and the first four chart series) must reach
// 3:1 against the card. chart-5 is the quiet "Other" bucket, always labelled in text, so it has no minimum.
const TEXT_PAIRS: [string, string][] = [
  ["text.default", "surface.card"],
  ["text.default", "surface.page"],
  ["text.muted", "surface.card"],
  ["text.muted", "surface.page"],
  ["accent", "surface.card"],
  ["accent-ink", "accent-soft"],
];
const MARKS = ["play", "chart.1", "chart.2", "chart.3", "chart.4"];

function isGroup(value: Json | undefined): value is Group {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function at(root: Group, path: string): Json | undefined {
  let node: Json | undefined = root;
  for (const key of path.split(".")) node = isGroup(node) ? node[key] : undefined;
  return node;
}

function group(root: Group, path: string): Group {
  const node = at(root, path);
  if (!isGroup(node)) throw new Error(`${path} is not a group`);
  return node;
}

function colorAt(root: Group, path: string): Color {
  const token = group(root, path);
  const value = token.$value;
  if (!isGroup(value)) throw new Error(`${path} has no color value`);
  return value as unknown as Color;
}

/** Every token in the file (a group with $value), with its dotted path and its type, inherited from parent groups. */
function allTokens(root: Group): { path: string; type: string | undefined; value: Json }[] {
  const found: { path: string; type: string | undefined; value: Json }[] = [];
  const walk = (node: Group, path: string[], inherited: string | undefined) => {
    const type = typeof node.$type === "string" ? node.$type : inherited;
    if ("$value" in node) {
      found.push({ path: path.join("."), type, value: node.$value as Json });
      return;
    }
    for (const [key, child] of Object.entries(node)) {
      if (!key.startsWith("$") && isGroup(child)) walk(child, [...path, key], type);
    }
  };
  walk(root, [], undefined);
  return found;
}

describe("token file shape", () => {
  const all = allTokens(file);

  test("every token has a type, set on it or on a parent group", () => {
    expect(all.filter((t) => t.type === undefined).map((t) => t.path)).toEqual([]);
  });

  test("names use no characters the format reserves", () => {
    expect(all.filter((t) => /[{}$]/.test(t.path)).map((t) => t.path)).toEqual([]);
  });

  test("every color has an sRGB value whose components match its hex", () => {
    const colors = all.filter((t) => t.type === "color");
    expect(colors.length).toBeGreaterThan(0);
    for (const { path, value } of colors) {
      const color = value as unknown as Color;
      expect({ path, space: color.colorSpace }).toEqual({ path, space: "srgb" });
      expect(color.hex).toMatch(/^#[0-9a-f]{6}$/);
      const fromHex = [1, 3, 5].map((i) => Number.parseInt(color.hex.slice(i, i + 2), 16) / 255);
      expect(color.components).toHaveLength(3);
      color.components.forEach((c, i) => {
        expect(Math.abs(c - (fromHex[i] ?? Number.NaN))).toBeLessThanOrEqual(0.00005);
      });
      if (color.alpha !== undefined) {
        expect(color.alpha).toBeGreaterThanOrEqual(0);
        expect(color.alpha).toBeLessThanOrEqual(1);
      }
    }
  });

  test("every dimension and duration is a number with an allowed unit", () => {
    for (const { path, type, value } of all) {
      if (type !== "dimension" && type !== "duration") continue;
      const v = value as { value: unknown; unit: unknown };
      expect({ path, ok: typeof v.value === "number" }).toEqual({ path, ok: true });
      expect(type === "dimension" ? ["px", "rem"] : ["ms", "s"]).toContain(v.unit as string);
    }
  });

  test("every alias points at a token that exists", () => {
    const paths = new Set(all.map((t) => t.path));
    const aliases = all.filter((t) => typeof t.value === "string" && t.value.startsWith("{"));
    expect(aliases.length).toBeGreaterThan(0);
    for (const { path, value } of aliases) {
      const target = (value as string).slice(1, -1);
      expect({ path, target, exists: paths.has(target) }).toEqual({ path, target, exists: true });
    }
  });
});

describe("shared scales", () => {
  test("spacing is 0, 2, 4, 8, 12, 16, 24, 32, 48, 64 and 96 px", () => {
    const space = group(file, "space");
    const values = Array.from({ length: 11 }, (_, i) => (group(space, String(i)).$value as { value: number }).value);
    expect(values).toEqual([0, 2, 4, 8, 12, 16, 24, 32, 48, 64, 96]);
  });

  test("radius has none, sm, md, lg and full", () => {
    expect(Object.keys(group(file, "radius")).filter((k) => !k.startsWith("$"))).toEqual([
      "none",
      "sm",
      "md",
      "lg",
      "full",
    ]);
  });

  test("motion has three durations and three easings", () => {
    expect(Object.keys(group(file, "duration")).filter((k) => !k.startsWith("$"))).toEqual(["fast", "base", "slow"]);
    expect(Object.keys(group(file, "ease")).filter((k) => !k.startsWith("$"))).toEqual(["standard", "enter", "exit"]);
  });
});

describe("preset themes", () => {
  test("there are exactly the twelve presets, each in light and dark", () => {
    const themes = group(file, "theme");
    expect(Object.keys(themes).filter((k) => !k.startsWith("$"))).toEqual(PRESETS);
    for (const id of PRESETS) {
      for (const mode of MODES) expect(isGroup(at(themes, `${id}.${mode}.color`))).toBe(true);
    }
  });

  for (const id of PRESETS) {
    for (const mode of MODES) {
      const colors = () => group(file, `theme.${id}.${mode}.color`);

      test(`${id} ${mode} sets every role color`, () => {
        const set = allTokens(colors()).map((t) => t.path);
        expect(set.sort()).toEqual([...ROLES].sort());
      });

      test(`${id} ${mode}: text pairs are at least 4.5:1`, () => {
        for (const [fg, bg] of TEXT_PAIRS) {
          const ratio = contrastRatio(colorAt(colors(), fg).hex, colorAt(colors(), bg).hex);
          expect({ pair: `${fg} on ${bg}`, passes: ratio >= 4.5 }).toEqual({ pair: `${fg} on ${bg}`, passes: true });
        }
      });

      test(`${id} ${mode}: marks are at least 3:1 on the card`, () => {
        for (const mark of MARKS) {
          const ratio = contrastRatio(colorAt(colors(), mark).hex, colorAt(colors(), "surface.card").hex);
          expect({ mark, passes: ratio >= 3 }).toEqual({ mark, passes: true });
        }
      });
    }
  }
});
