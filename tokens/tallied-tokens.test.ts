import { describe, expect, test } from "bun:test";
import { contrastRatio } from "./contrast.ts";
import tokens from "./tallied.tokens.json";

// The token file is read as plain JSON here, so these tests check its shape for themselves instead of trusting a type.
type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
type Group = { [key: string]: Json };
type Token = { path: string; type: string | undefined; value: Json };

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
// Where each foreground role may be used, and so what's tested. Text and the accent sit on the page and the card and
// must reach WCAG AA for body text (4.5:1). accent-ink is only for text on an accent-soft fill (pills): in the high
// contrast presets accent-soft is a solid inverse fill, so no other text role is meant to sit on it.
const TEXT_PAIRS: [string, string][] = [
  ["text.default", "surface.card"],
  ["text.default", "surface.page"],
  ["text.muted", "surface.card"],
  ["text.muted", "surface.page"],
  ["accent", "surface.card"],
  ["accent", "surface.page"],
  ["accent-ink", "accent-soft"],
];
// Marks (the playful layer and the first four chart series) must reach 3:1 on the card and the page. chart-5 is the
// quiet "Other" bucket, which is always labelled in text, so it has no minimum.
const MARKS = ["play", "chart.1", "chart.2", "chart.3", "chart.4"];
const MARK_GROUNDS = ["surface.card", "surface.page"];
const SHADOW_LEVELS = ["0", "1", "2", "3"];
const ALIAS = /^\{([^{}]+)\}$/;

function isGroup(value: Json | undefined): value is Group {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function childKeys(node: Group): string[] {
  return Object.keys(node).filter((key) => !key.startsWith("$"));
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

function hexAt(root: Group, path: string): string {
  const value = group(root, path).$value;
  const hex = isGroup(value) ? value.hex : undefined;
  if (typeof hex !== "string") throw new Error(`${path} has no hex color value`);
  return hex;
}

function numberAt(root: Group, path: string): number {
  const value = group(root, path).$value;
  const number = isGroup(value) ? value.value : undefined;
  if (typeof number !== "number") throw new Error(`${path} has no numeric value`);
  return number;
}

/** Every group key in the file, with its dotted path, so names can be checked one by one. */
function allKeys(root: Group): { path: string; key: string }[] {
  const found: { path: string; key: string }[] = [];
  const walk = (node: Group, path: string[]) => {
    if ("$value" in node) return;
    for (const [key, child] of Object.entries(node)) {
      if (key.startsWith("$") || !isGroup(child)) continue;
      found.push({ path: [...path, key].join("."), key });
      walk(child, [...path, key]);
    }
  };
  walk(root, []);
  return found;
}

/** Every token in the file (a group with $value), with its dotted path and its type, inherited from parent groups. */
function allTokens(root: Group): Token[] {
  const found: Token[] = [];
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

/** Problems with one color value (sRGB, a #rrggbb hex, components that match it, alpha in range), or none. */
function colorProblems(value: Json | undefined): string[] {
  if (!isGroup(value)) return ["not an object"];
  const problems: string[] = [];
  if (value.colorSpace !== "srgb") problems.push(`colorSpace ${JSON.stringify(value.colorSpace)}`);
  const hex = value.hex;
  if (typeof hex !== "string" || !/^#[0-9a-f]{6}$/.test(hex)) return [...problems, `hex ${JSON.stringify(hex)}`];
  const fromHex = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255);
  const components = value.components;
  if (!Array.isArray(components) || components.length !== 3) return [...problems, "components isn't 3 numbers"];
  components.forEach((c, i) => {
    if (typeof c !== "number" || Math.abs(c - (fromHex[i] ?? Number.NaN)) > 0.00005) {
      problems.push(`component ${i} ${JSON.stringify(c)} doesn't match ${hex}`);
    }
  });
  const alpha = value.alpha;
  if (alpha !== undefined && (typeof alpha !== "number" || alpha < 0 || alpha > 1)) {
    problems.push(`alpha ${JSON.stringify(alpha)}`);
  }
  return problems;
}

function dimensionProblems(value: Json | undefined, units: string[]): string[] {
  if (!isGroup(value)) return ["not an object"];
  const problems: string[] = [];
  if (typeof value.value !== "number") problems.push(`value ${JSON.stringify(value.value)}`);
  if (typeof value.unit !== "string" || !units.includes(value.unit))
    problems.push(`unit ${JSON.stringify(value.unit)}`);
  return problems;
}

/** Problems with a token's value for its type, or none. Aliases are checked separately. */
function valueProblems(token: Token): string[] {
  const { type, value } = token;
  if (typeof value === "string" && value.startsWith("{")) return [];
  switch (type) {
    case "color":
      return colorProblems(value);
    case "dimension":
      return dimensionProblems(value, ["px", "rem"]);
    case "duration":
      return dimensionProblems(value, ["ms", "s"]);
    case "cubicBezier": {
      const ok =
        Array.isArray(value) &&
        value.length === 4 &&
        value.every((n) => typeof n === "number") &&
        [value[0], value[2]].every((x) => typeof x === "number" && x >= 0 && x <= 1);
      return ok ? [] : ["not four numbers with x1 and x2 in [0, 1]"];
    }
    case "fontWeight":
      return typeof value === "number" && value >= 1 && value <= 1000 ? [] : ["not a number from 1 to 1000"];
    case "fontFamily":
      return typeof value === "string" || (Array.isArray(value) && value.every((f) => typeof f === "string"))
        ? []
        : ["not a string or a list of strings"];
    case "shadow": {
      if (!isGroup(value)) return ["not an object"];
      const problems = colorProblems(value.color).map((p) => `color: ${p}`);
      for (const part of ["offsetX", "offsetY", "blur", "spread"]) {
        problems.push(...dimensionProblems(value[part], ["px", "rem"]).map((p) => `${part}: ${p}`));
      }
      return problems;
    }
    default:
      return [`unexpected type ${JSON.stringify(type)}`];
  }
}

describe("token file shape", () => {
  const all = allTokens(file);

  test("every token has a type, set on it or on a parent group", () => {
    expect(all.filter((t) => t.type === undefined).map((t) => t.path)).toEqual([]);
  });

  test("no name uses a character the format reserves ({, }, . or a leading $)", () => {
    expect(allKeys(file).filter(({ key }) => /[{}.]/.test(key) || key.startsWith("$"))).toEqual([]);
  });

  test("every value is valid for its type, including the colors and sizes inside shadows", () => {
    const problems = all.flatMap((t) => valueProblems(t).map((p) => `${t.path}: ${p}`));
    expect(problems).toEqual([]);
    expect(all.filter((t) => t.type === "shadow").length).toBe(PRESETS.length * MODES.length * SHADOW_LEVELS.length);
  });

  test("every alias is well formed and points at a token that exists", () => {
    const paths = new Set(all.map((t) => t.path));
    const aliases = all.filter((t) => typeof t.value === "string" && t.value.startsWith("{"));
    expect(aliases.length).toBeGreaterThan(0);
    for (const { path, value } of aliases) {
      const target = ALIAS.exec(value as string)?.[1];
      expect({ path, target, exists: target !== undefined && paths.has(target) }).toEqual({
        path,
        target,
        exists: true,
      });
    }
  });
});

describe("shared scales", () => {
  test("spacing is 0, 2, 4, 8, 12, 16, 24, 32, 48, 64 and 96 px", () => {
    expect(childKeys(group(file, "space")).map((k) => numberAt(file, `space.${k}`))).toEqual([
      0, 2, 4, 8, 12, 16, 24, 32, 48, 64, 96,
    ]);
  });

  test("radius is none 0, sm 4, md 8, lg 12 and full (a pill) px", () => {
    const radius = Object.fromEntries(childKeys(group(file, "radius")).map((k) => [k, numberAt(file, `radius.${k}`)]));
    expect(radius).toEqual({ none: 0, sm: 4, md: 8, lg: 12, full: 9999 });
  });

  test("durations are fast 120, base 200 and slow 320 ms", () => {
    const durations = Object.fromEntries(
      childKeys(group(file, "duration")).map((k) => [k, numberAt(file, `duration.${k}`)]),
    );
    expect(durations).toEqual({ fast: 120, base: 200, slow: 320 });
  });

  test("easings are standard, enter and exit with their curves", () => {
    const ease = Object.fromEntries(childKeys(group(file, "ease")).map((k) => [k, group(file, `ease.${k}`).$value]));
    expect(ease).toEqual({ standard: [0.2, 0, 0, 1], enter: [0, 0, 0, 1], exit: [0.3, 0, 1, 1] });
  });
});

describe("preset themes", () => {
  test("there are exactly the twelve presets, each in light and dark", () => {
    const themes = group(file, "theme");
    expect(childKeys(themes)).toEqual(PRESETS);
    for (const id of PRESETS) {
      for (const mode of MODES) expect(isGroup(at(themes, `${id}.${mode}.color`))).toBe(true);
    }
  });

  for (const id of PRESETS) {
    test(`${id} lists its font faces`, () => {
      const extensions = group(file, `theme.${id}`).$extensions;
      const faces = isGroup(extensions) ? extensions["tallied.faces"] : undefined;
      expect(Array.isArray(faces) && faces.length > 0 && faces.every((f) => typeof f === "string")).toBe(true);
    });

    for (const mode of MODES) {
      const colors = () => group(file, `theme.${id}.${mode}.color`);

      test(`${id} ${mode} sets every role color and every shadow level`, () => {
        expect(
          allTokens(colors())
            .map((t) => t.path)
            .sort(),
        ).toEqual([...ROLES].sort());
        expect(childKeys(group(file, `theme.${id}.${mode}.shadow`))).toEqual(SHADOW_LEVELS);
      });

      test(`${id} ${mode}: text pairs are at least 4.5:1`, () => {
        for (const [fg, bg] of TEXT_PAIRS) {
          const ratio = contrastRatio(hexAt(colors(), fg), hexAt(colors(), bg));
          expect({ pair: `${fg} on ${bg}`, passes: ratio >= 4.5 }).toEqual({ pair: `${fg} on ${bg}`, passes: true });
        }
      });

      test(`${id} ${mode}: marks are at least 3:1 on the card and the page`, () => {
        for (const mark of MARKS) {
          for (const ground of MARK_GROUNDS) {
            const ratio = contrastRatio(hexAt(colors(), mark), hexAt(colors(), ground));
            const pair = `${mark} on ${ground}`;
            expect({ pair, passes: ratio >= 3 }).toEqual({ pair, passes: true });
          }
        }
      });
    }
  }
});
