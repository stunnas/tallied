import { describe, expect, test } from "bun:test";
import { contrastRatio } from "../../../../../tokens/contrast.ts";
import type { CardLook } from "../../card/render.tsx";
import { colors, PRESETS } from "../../card/theme.ts";
import { LANGUAGE_LOGOS } from "../language-logos.ts";
import {
  type ColorCandidate,
  distance,
  fitted,
  languagePaints,
  MIN_CONTRAST,
  MIN_DISTANCE,
} from "./language-colors.ts";

const look = (extra: Partial<CardLook> = {}): CardLook => ({
  layout: "signal",
  preset: "signal",
  mode: "auto",
  width: "narrow",
  ...extra,
});
const lang = (name: string, color?: string): ColorCandidate => ({
  name,
  ...(color === undefined ? {} : { color }),
  logo: Object.hasOwn(LANGUAGE_LOGOS, name) ? LANGUAGE_LOGOS[name] : undefined,
});

describe("fitting a color to the card", () => {
  test("keeps a color that already reaches 3:1, and darkens or lightens one that doesn't only as far as it must", () => {
    expect(fitted("#3178c6", "#ffffff", "light")).toBe("#3178c6");
    const go = fitted("#00add8", "#ffffff", "light");
    expect(contrastRatio(go, "#ffffff")).toBeGreaterThanOrEqual(MIN_CONTRAST);
    // One step less dark and it wouldn't reach 3:1.
    expect(contrastRatio(go, "#ffffff")).toBeLessThan(MIN_CONTRAST + 0.3);
    const rust = fitted("#000000", "#0b0e24", "dark");
    expect(contrastRatio(rust, "#0b0e24")).toBeGreaterThanOrEqual(MIN_CONTRAST);
  });

  test.each(PRESETS)("%s: every language's own color is fitted to reach 3:1 on its card in both modes", (preset) => {
    const { classes } = languagePaints(
      [lang("JavaScript", "#f1e05a"), lang("Shell", "#89e051"), lang("C", "#555555"), lang("Rust", "#dea584")],
      look({ preset }),
    );
    for (const c of classes) {
      for (const mode of ["light", "dark"] as const) {
        expect(contrastRatio(c.values[mode] ?? "", colors(preset, mode)["surface.card"])).toBeGreaterThanOrEqual(3);
      }
    }
  });
});

describe("picking each language's color", () => {
  test("takes each language's own color, as a class with a value per mode, and Other the last chart color", () => {
    const { paints, classes } = languagePaints(
      [lang("TypeScript", "#3178c6"), lang("Rust", "#dea584"), lang("Other")],
      look(),
    );
    expect(paints).toEqual(["lang-1", "lang-2", "chart-5"]);
    expect(classes.map((c) => c.name)).toEqual(["lang-1", "lang-2"]);
    expect(classes[0]?.values).toEqual({ light: "#3178c6", dark: "#3178c6" });
  });

  test("never gives two languages colors a reader could confuse: the second tries its logo's colors, then a chart color", () => {
    // Python's own color is close to TypeScript's; its logo's lighter blue isn't.
    const { classes } = languagePaints([lang("TypeScript", "#3178c6"), lang("Python", "#3572a5")], look());
    expect(classes).toHaveLength(2);
    expect(classes[1]?.values.light).not.toBe(fitted("#3572a5", colors("signal", "light")["surface.card"], "light"));
    // With no logo and a color too close, a chart color.
    const twin = languagePaints([lang("TypeScript", "#3178c6"), lang("Imaginary", "#3278c5")], look());
    expect(twin.paints).toEqual(["lang-1", "chart-1"]);
    for (const set of [classes]) {
      for (const mode of ["light", "dark"] as const) {
        const values = set.map((c) => c.values[mode] ?? "");
        expect(distance(values[0] ?? "", values[1] ?? "")).toBeGreaterThanOrEqual(MIN_DISTANCE);
      }
    }
  });

  test("a language with no color of its own takes a chart color no one else on the card uses", () => {
    const { paints } = languagePaints([lang("Imaginary"), lang("Unnamed"), lang("Other")], look());
    expect(paints).toEqual(["chart-1", "chart-2", "chart-5"]);
  });

  test("picks the same colors whether the card is light, dark or follows the reader", () => {
    const languages = [
      lang("TypeScript", "#3178c6"),
      lang("Rust", "#dea584"),
      lang("Go", "#00add8"),
      lang("Python", "#3572a5"),
    ];
    const auto = languagePaints(languages, look());
    for (const mode of ["light", "dark"] as const) expect(languagePaints(languages, look({ mode }))).toEqual(auto);
  });

  test("with the preset's colors, takes the chart colors in order, Other the last, and adds no classes", () => {
    expect(
      languagePaints(
        [lang("TypeScript", "#3178c6"), lang("Rust", "#dea584"), lang("Other")],
        look({ languageColors: "preset" }),
      ),
    ).toEqual({ paints: ["chart-1", "chart-2", "chart-5"], classes: [] });
  });
});
