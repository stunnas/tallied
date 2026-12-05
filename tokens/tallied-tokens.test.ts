import { describe, expect, test } from "bun:test";
import { contrastRatio } from "./contrast.ts";
import tokens from "./tallied.tokens.json";
import {
  aliasTarget,
  allKeys,
  allTokens,
  at,
  childKeys,
  type Group,
  group,
  hexAt,
  isGroup,
  valueProblems,
} from "./token-checks.ts";

// The token file is read as plain JSON, so these tests check its shape for themselves instead of trusting a type.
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
// Where each foreground role may be used, and so what's tested, in every preset: text and the accent sit on the page
// and the card and must reach WCAG AA for body text (4.5:1); accent-ink is the only text role on an accent-soft fill
// (pills). The rule holds everywhere because in the high contrast presets accent-soft is a solid inverse fill.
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
// Which face fills each type role, per preset: the rule is in the token file's $description. EXPECTED_ROLES pins each
// preset's mapping; with fewer than three faces, text takes the display face unless that's a pixel face (Matrix).
const FACE_ROLES = ["display", "text", "mono"] as const;
const MONO_FALLBACK = "Geist Mono";
// The monospaced faces any preset lists: a preset that lists one uses it for figures, never the fallback.
const MONO_FACES = ["Geist Mono", "IBM Plex Mono", "JetBrains Mono"];
const EXPECTED_ROLES: Record<string, [display: string, text: string, mono: string]> = {
  signal: ["Bricolage Grotesque", "Geist", "Geist Mono"],
  instrument: ["IBM Plex Sans", "IBM Plex Sans", "IBM Plex Mono"],
  ledger: ["Schibsted Grotesk", "Schibsted Grotesk", "JetBrains Mono"],
  monochrome: ["Geist", "Geist", "Geist Mono"],
  "high-contrast": ["Atkinson Hyperlegible Next", "Atkinson Hyperlegible Next", "Geist Mono"],
  matrix: ["VT323", "IBM Plex Mono", "IBM Plex Mono"],
  synthwave: ["Orbitron", "Geist", "Geist Mono"],
  sunrise: ["Outfit", "Outfit", "Geist Mono"],
  "deep-sea": ["Sora", "Sora", "Geist Mono"],
  forest: ["Manrope", "Manrope", "Geist Mono"],
  bubblegum: ["Fredoka", "Fredoka", "Geist Mono"],
  ember: ["Unbounded", "Geist", "Geist Mono"],
};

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

  test("every alias is well formed and points at an existing token of the same type", () => {
    const types = new Map(all.map((t) => [t.path, t.type]));
    const aliases = all.filter((t) => typeof t.value === "string" && t.value.startsWith("{"));
    expect(aliases.length).toBeGreaterThan(0);
    for (const { path, type, value } of aliases) {
      const target = aliasTarget(value);
      const targetType = target === undefined ? undefined : types.get(target);
      expect({ path, target, type: targetType }).toEqual({ path, target: expect.any(String), type });
    }
  });
});

describe("shared scales", () => {
  /** A scale group's values by name, in file order. */
  const scale = (path: string) =>
    Object.fromEntries(childKeys(group(file, path)).map((k) => [k, group(file, `${path}.${k}`).$value]));
  const px = (value: number) => ({ value, unit: "px" });

  test("spacing is 0, 2, 4, 8, 12, 16, 24, 32, 48, 64 and 96 px", () => {
    expect(Object.values(scale("space"))).toEqual([0, 2, 4, 8, 12, 16, 24, 32, 48, 64, 96].map(px));
  });

  test("radius is none 0, sm 4, md 8, lg 12 and full (a pill) px", () => {
    expect(scale("radius")).toEqual({ none: px(0), sm: px(4), md: px(8), lg: px(12), full: px(9999) });
  });

  test("durations are fast 120, base 200 and slow 320 ms", () => {
    const ms = (value: number) => ({ value, unit: "ms" });
    expect(scale("duration")).toEqual({ fast: ms(120), base: ms(200), slow: ms(320) });
  });

  test("easings are standard, enter and exit with their curves", () => {
    expect(scale("ease")).toEqual({ standard: [0.2, 0, 0, 1], enter: [0, 0, 0, 1], exit: [0.3, 0, 1, 1] });
  });
});

describe("Signal's shadows", () => {
  // Every other preset is checked against Signal's shadows, so Signal's own values are pinned here.
  const level = (offsetY: number, blur: number, alpha: number) => ({ offsetX: 0, offsetY, blur, spread: 0, alpha });
  const read = (mode: string, k: string) => {
    const v = group(file, `theme.signal.${mode}.shadow.${k}`).$value as Group;
    const n = (part: string) => (v[part] as Group).value;
    return {
      offsetX: n("offsetX"),
      offsetY: n("offsetY"),
      blur: n("blur"),
      spread: n("spread"),
      alpha: (v.color as Group).alpha,
    };
  };

  test("light: none, then 1/2 at 0.06, 4/12 at 0.12, 12/32 at 0.18", () => {
    expect(["0", "1", "2", "3"].map((k) => read("light", k))).toEqual([
      level(0, 0, 0),
      level(1, 2, 0.06),
      level(4, 12, 0.12),
      level(12, 32, 0.18),
    ]);
  });

  test("dark: none, then 1/2 at 0.4, 4/12 at 0.5, 12/32 at 0.6", () => {
    expect(["0", "1", "2", "3"].map((k) => read("dark", k))).toEqual([
      level(0, 0, 0),
      level(1, 2, 0.4),
      level(4, 12, 0.5),
      level(12, 32, 0.6),
    ]);
  });
});

describe("the card's component tokens", () => {
  test("widths, padding, radii, border and rules come from the shared scales or are set here", () => {
    const card = group(file, "card");
    expect(group(card, "width-narrow").$value).toEqual({ value: 410, unit: "px" });
    expect(group(card, "width-wide").$value).toEqual({ value: 830, unit: "px" });
    expect(group(card, "padding").$value).toBe("{space.6}");
    expect(group(card, "radius").$value).toBe("{radius.lg}");
    expect(group(card, "radius-instrument").$value).toBe("{radius.md}");
    expect(group(card, "radius-ledger").$value).toBe("{radius.sm}");
    expect(group(card, "border-width").$value).toEqual({ value: 1, unit: "px" });
    expect(group(card, "rule-heavy-width").$value).toEqual({ value: 2, unit: "px" });
  });

  test("the border's roles, normal and under more contrast, are color roles every preset sets", () => {
    const extensions = group(file, "card").$extensions;
    if (!isGroup(extensions)) throw new Error("card has no $extensions");
    for (const key of ["tallied.border", "tallied.border-contrast"]) {
      expect(ROLES).toContain(extensions[key] as string);
    }
  });

  test("a black-or-white logo is exactly black on light and exactly white on dark", () => {
    const extensions = group(file, "card").$extensions;
    if (!isGroup(extensions)) throw new Error("card has no $extensions");
    expect(extensions["tallied.mono-logo"]).toEqual({ light: "#000000", dark: "#ffffff" });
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

    test(`${id} maps a face to each type role, from its own faces or the mono fallback`, () => {
      const extensions = group(file, `theme.${id}`).$extensions;
      const faces = isGroup(extensions) ? extensions["tallied.faces"] : undefined;
      const roles = isGroup(extensions) ? extensions["tallied.faceRoles"] : undefined;
      if (!Array.isArray(faces) || !isGroup(roles)) throw new Error(`${id} has no faces or roles`);
      expect(Object.keys(roles).sort()).toEqual([...FACE_ROLES].sort());
      const outside = FACE_ROLES.filter((role) => {
        const face = roles[role];
        return !(faces.includes(face as string) || (role === "mono" && face === MONO_FALLBACK));
      });
      expect(outside).toEqual([]);
      const ownMono = faces.find((face) => MONO_FACES.includes(face as string));
      expect(roles.mono).toBe(ownMono ?? MONO_FALLBACK);
      // Every face the preset lists fills at least one role, so none is embedded for nothing.
      expect(faces.filter((face) => !FACE_ROLES.some((role) => roles[role] === face))).toEqual([]);
      expect(FACE_ROLES.map((role) => roles[role])).toEqual(EXPECTED_ROLES[id] ?? []);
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

      test(`${id} ${mode}: shadows follow Signal's pattern, tinted with this preset's text color in light mode`, () => {
        const tint = mode === "light" ? hexAt(colors(), "text.default") : "#000000";
        for (const level of SHADOW_LEVELS) {
          const mine = group(file, `theme.${id}.${mode}.shadow.${level}`).$value as Group;
          const signal = group(file, `theme.signal.${mode}.shadow.${level}`).$value as Group;
          const { color: myColor, ...myShape } = mine;
          const { color: signalColor, ...signalShape } = signal;
          const alpha = (signalColor as Group).alpha;
          expect({ level, shape: myShape, alpha: (myColor as Group).alpha }).toEqual({
            level,
            shape: signalShape,
            alpha,
          });
          if (alpha !== 0) expect({ level, hex: (myColor as Group).hex }).toEqual({ level, hex: tint });
        }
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

      test(`${id} ${mode}: a black-or-white logo is at least 3:1 on the card and the page`, () => {
        const extensions = group(file, "card").$extensions;
        if (!isGroup(extensions)) throw new Error("card has no $extensions");
        const logo = (extensions["tallied.mono-logo"] as Record<string, string>)[mode] ?? "";
        for (const ground of MARK_GROUNDS) {
          const pair = `mono-logo on ${ground}`;
          expect({ pair, passes: contrastRatio(logo, hexAt(colors(), ground)) >= 3 }).toEqual({ pair, passes: true });
        }
      });
    }
  }
});
