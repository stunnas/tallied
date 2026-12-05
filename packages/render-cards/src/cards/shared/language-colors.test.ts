import { describe, expect, test } from "bun:test";
import { contrastRatio } from "../../../../../tokens/contrast.ts";
import type { CardLook } from "../../card/render.tsx";
import { colors, PRESETS, themeCss } from "../../card/theme.ts";
import { LANGUAGE_LOGOS, type LanguageLogo } from "../language-logos.ts";
import {
  type ColorCandidate,
  chroma,
  colorSource,
  distance,
  fitted,
  languagePaints,
  MIN_CHROMA,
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
const lang = (name: string, color?: string, logo?: LanguageLogo): ColorCandidate => ({
  name,
  ...(color === undefined ? {} : { color }),
  logo: logo ?? (Object.hasOwn(LANGUAGE_LOGOS, name) ? LANGUAGE_LOGOS[name] : undefined),
});
/** A logo in its own colors, painted with `paints`, for testing which colors are tried. */
const ownLogo = (paints: readonly (readonly [string, number])[]): LanguageLogo => ({
  brand: "Test",
  color: "own",
  size: 24,
  onLight: true,
  onDark: true,
  colors: paints,
  art: [],
  shape: { size: 24, nodes: [] },
});
const names = (l: readonly ColorCandidate[], extra: Partial<CardLook> = {}) => languagePaints(l, look(extra)).paints;

describe("where a card's language colors come from", () => {
  test("each language's own, except in Monochrome and High contrast, whose palettes are their point; a set source wins", () => {
    for (const preset of PRESETS) {
      const expected = preset === "monochrome" || preset === "high-contrast" ? "preset" : "language";
      expect([preset, colorSource(look({ preset }))]).toEqual([preset, expected]);
    }
    expect(colorSource(look({ preset: "monochrome", languageColors: "language" }))).toBe("language");
    expect(colorSource(look({ preset: "signal", languageColors: "preset" }))).toBe("preset");
  });

  test("with the preset's colors: the chart colors in order, Other the last, and no classes", () => {
    expect(
      languagePaints(
        [lang("TypeScript", "#3178c6"), lang("Rust", "#dea584"), lang("Other")],
        look({ languageColors: "preset" }),
      ),
    ).toEqual({ paints: ["chart-1", "chart-2", "chart-5"], classes: [] });
  });
});

describe("fitting a color to the card", () => {
  test("keeps a color that already reaches 3:1, and darkens or lightens one only as far as it must", () => {
    expect(fitted("#3178c6", "#ffffff", "light")).toBe("#3178c6");
    const go = fitted("#00add8", "#ffffff", "light");
    expect(contrastRatio(go, "#ffffff")).toBeGreaterThanOrEqual(MIN_CONTRAST);
    // The step before it, one fiftieth less dark, doesn't reach 3:1.
    const steps = Array.from({ length: 51 }, (_, i) => i);
    const step = steps.find((i) => fitted("#00add8", "#ffffff", "light") === mixed("#00add8", 0, i / 50)) ?? 0;
    expect(step).toBeGreaterThan(0);
    expect(contrastRatio(mixed("#00add8", 0, (step - 1) / 50), "#ffffff")).toBeLessThan(MIN_CONTRAST);
    expect(contrastRatio(fitted("#000000", "#0b0e24", "dark"), "#0b0e24")).toBeGreaterThanOrEqual(MIN_CONTRAST);
  });

  test.each(PRESETS)("%s: every language's own color is fitted to reach 3:1 on its card in both modes", (preset) => {
    const { classes } = languagePaints(
      [lang("JavaScript", "#f1e05a"), lang("Shell", "#89e051"), lang("C", "#555555"), lang("Rust", "#dea584")],
      look({ preset, languageColors: "language" }),
    );
    expect(classes.length).toBeGreaterThan(0);
    for (const c of classes) {
      for (const mode of ["light", "dark"] as const) {
        expect(contrastRatio(c.values[mode] ?? "", colors(preset, mode)["surface.card"])).toBeGreaterThanOrEqual(3);
      }
    }
  });
});

describe("picking each language's color", () => {
  test("takes GitHub's color for a language whose logo is tinted or missing, as a class per mode; Other the last chart color", () => {
    const { paints, classes } = languagePaints(
      [lang("TypeScript", "#3178c6"), lang("Rust", "#dea584"), lang("Other")],
      look(),
    );
    expect(paints).toEqual(["lang-1", "lang-2", "chart-5"]);
    expect(classes[0]).toEqual({ name: "lang-1", values: { light: "#3178c6", dark: "#3178c6" } });
  });

  test("takes a logo's own color for a language whose logo is drawn in its own colors, so the two match", () => {
    // Java's logo is blue and red; GitHub's Java is brown.
    const { classes } = languagePaints([lang("Java", "#b07219")], look());
    const java = LANGUAGE_LOGOS.Java;
    const logoColors = java?.color === "own" ? java.colors.map(([c]) => c) : [];
    expect(logoColors).toContain(classes[0]?.values.dark ?? "missing");
  });

  test("tries a logo's colors in order, widening #rgb, skipping greys and partly transparent ones", () => {
    const logo = ownLogo([
      ["#ffffff", 1],
      ["#888", 1],
      ["#f00", 0.5],
      ["#0ad", 1],
    ]);
    expect(chroma("#888888")).toBeLessThan(MIN_CHROMA);
    const { classes } = languagePaints([lang("Imaginary", "#3178c6", logo)], look());
    expect(classes[0]?.values.dark).toBe(fitted("#00aadd", colors("signal", "dark")["surface.card"], "dark"));
  });

  test("keeps languages apart: a second too close to the first tries its logo's colors, then a chart color", () => {
    const { classes } = languagePaints([lang("TypeScript", "#3178c6"), lang("Python", "#3572a5")], look());
    expect(classes).toHaveLength(2);
    for (const mode of ["light", "dark"] as const) {
      expect(distance(classes[0]?.values[mode] ?? "", classes[1]?.values[mode] ?? "")).toBeGreaterThanOrEqual(
        MIN_DISTANCE,
      );
    }
    expect(names([lang("TypeScript", "#3178c6"), lang("Imaginary", "#3278c5")])).toEqual(["lang-1", "chart-1"]);
  });

  test("a logo color too close to one already taken gives way to the logo's next color", () => {
    const logo = ownLogo([
      ["#3178c6", 1],
      ["#dea584", 1],
    ]);
    const { classes } = languagePaints([lang("TypeScript", "#3178c6"), lang("Imaginary", "#3178c6", logo)], look());
    expect(classes[1]?.values.light).toBe(fitted("#dea584", colors("signal", "light")["surface.card"], "light"));
  });

  test("a language with no color of its own takes a chart color no one else on the card uses", () => {
    expect(names([lang("Imaginary"), lang("Unnamed"), lang("Other")])).toEqual(["chart-1", "chart-2", "chart-5"]);
  });

  test("on a crowded card, takes the free chart color farthest from the rest, and the last one when none is free", () => {
    // Four languages take Signal's first two chart colors and colors a little off its third and fourth, as classes...
    const theme = { light: colors("signal", "light"), dark: colors("signal", "dark") };
    const roles = ["chart.1", "chart.2", "chart.3", "chart.4"] as const;
    const own = [theme.light["chart.1"], theme.light["chart.2"], mixed(theme.light["chart.3"], 255, 0.1)];
    const crowd = [...own, mixed(theme.light["chart.4"], 255, 0.2)].map((c, i) => lang(`L${i}`, c));
    const { paints, classes } = languagePaints([...crowd, lang("Imaginary"), lang("Other")], look());
    expect(paints.slice(0, 4)).toEqual(["lang-1", "lang-2", "lang-3", "lang-4"]);
    // ...so no free chart color is far enough from them and Other's, and each is a different distance away...
    const taken = [...classes.map((c) => c.values), { light: theme.light["chart.5"], dark: theme.dark["chart.5"] }];
    const gaps = roles.map((r) =>
      Math.min(...taken.flatMap((v) => (["light", "dark"] as const).map((m) => distance(v[m], theme[m][r])))),
    );
    expect(Math.max(...gaps)).toBeLessThan(MIN_DISTANCE);
    expect(new Set(gaps.map((g) => g.toFixed(3))).size).toBeGreaterThan(2);
    // ...and the colorless one takes the farthest of them: chart.4.
    expect(gaps.indexOf(Math.max(...gaps))).toBe(3);
    expect(paints[4]).toBe("chart-4");
    expect(paints[5]).toBe("chart-5");
    // With every chart color but Other's taken, a fifth colorless language takes the last of them.
    const five = names(["A", "B", "C", "D", "E"].map((n) => lang(n)));
    expect(five).toEqual(["chart-1", "chart-2", "chart-3", "chart-4", "chart-4"]);
  });

  test("a color tallied.yml picks is used in place of the card's own pick, fitted, whatever the source", () => {
    const picked = (color: string, name = "Rust"): ColorCandidate => ({ ...lang(name, color), colorChosen: true });
    const card = (mode: "light" | "dark") => colors("signal", mode)["surface.card"];
    const red = { light: fitted("#ff0000", card("light"), "light"), dark: fitted("#ff0000", card("dark"), "dark") };
    // In place of GitHub's color, and of the logo's for one in its own colors.
    for (const source of ["language", "preset"] as const) {
      const { paints, classes } = languagePaints(
        [lang("TypeScript", "#3178c6"), picked("#ff0000", "Java"), picked("#FF0000", "Other")],
        look({ languageColors: source }),
      );
      const valuesOf = (paint: string | undefined) => classes.find((c) => c.name === paint)?.values;
      expect([valuesOf(paints[1]), valuesOf(paints[2])]).toEqual([red, red]);
      expect(paints[0]).toBe(source === "preset" ? "chart-1" : "lang-1");
    }
  });

  test("from the preset's colors, the others pass over a chart color too close to a pick, Other's included", () => {
    const theme = colors("signal", "light");
    const preset = look({ languageColors: "preset" });
    const pick = (name: string, color: string): ColorCandidate => ({ ...lang(name, color), colorChosen: true });
    // Rust's pick is chart.1 itself, so TypeScript takes chart.2, Go chart.3, and Other keeps chart.5.
    const first = languagePaints(
      [lang("TypeScript"), pick("Rust", theme["chart.1"]), lang("Go"), lang("Other")],
      preset,
    );
    expect(first.paints).toEqual(["chart-2", "lang-1", "chart-3", "chart-5"]);
    // A pick at chart.5 sends Other to the next chart color left. High contrast's chart.5 already reaches 3:1, so the
    // pick, fitted, stays chart.5 (Signal's would be darkened away from it).
    const contrast = colors("high-contrast", "light");
    const other = languagePaints(
      [pick("Rust", contrast["chart.5"]), lang("Go"), lang("Other")],
      look({ preset: "high-contrast" }),
    );
    expect(other.paints).toEqual(["lang-1", "chart-1", "chart-2"]);
    // With no pick, the chart colors in order, as before.
    expect(languagePaints([lang("TypeScript"), lang("Go"), lang("Other")], preset).paints).toEqual([
      "chart-1",
      "chart-2",
      "chart-5",
    ]);
  });

  test("when picks rule out every chart color left, the one farthest from them", () => {
    const contrast = colors("high-contrast", "light");
    const pick = (name: string, color: string): ColorCandidate => ({ ...lang(name, color), colorChosen: true });
    const roles = ["chart.1", "chart.2", "chart.3", "chart.4"] as const;
    const { paints } = languagePaints(
      [...roles.map((r, i) => pick(`L${i}`, contrast[r])), lang("Imaginary"), lang("Other")],
      look({ preset: "high-contrast", languageColors: "preset" }),
    );
    // Chart.5 is the only one the picks leave alone: the language takes it, as Other does.
    expect(paints).toEqual(["lang-1", "lang-2", "lang-3", "lang-4", "chart-5", "chart-5"]);
    // With every chart color too close to a pick, the farthest: chart.2, whose pick is a little off it (not the first
    // role the search starts from, nor the last language's chart.4, nor Other's chart.5).
    const offTwo = mixed(contrast["chart.2"], 0, 0.03);
    const offBy = distance(fitted(offTwo, contrast["surface.card"], "light"), contrast["chart.2"]);
    expect(offBy).toBeGreaterThan(0);
    expect(offBy).toBeLessThan(MIN_DISTANCE);
    const close = [contrast["chart.1"], contrast["chart.3"], contrast["chart.4"], contrast["chart.5"], offTwo];
    const crowded = languagePaints(
      [...close.map((c, i) => pick(`P${i}`, c)), lang("Imaginary")],
      look({ preset: "high-contrast", languageColors: "preset" }),
    );
    expect(crowded.paints[5]).toBe("chart-2");
  });

  test("from each language's own colors, Other leaves the last chart color to a pick too close to it", () => {
    const contrast = colors("high-contrast", "light");
    const { paints } = languagePaints(
      [lang("TypeScript", "#3178c6"), { ...lang("Rust", contrast["chart.5"]), colorChosen: true }, lang("Other")],
      look({ preset: "high-contrast", languageColors: "language" }),
    );
    expect(paints).toEqual(["lang-1", "lang-2", "chart-1"]);
  });

  test("a picked color for Other is kept apart from like any other pick", () => {
    // Other's pick is TypeScript's own blue, so TypeScript takes a chart color.
    const { paints } = languagePaints(
      [lang("TypeScript", "#3178c6"), { ...lang("Other", "#3178c6"), colorChosen: true }],
      look(),
    );
    expect(paints).toEqual(["chart-1", "lang-1"]);
  });

  test("a picked color is taken first, so the card's other languages keep apart from it", () => {
    // TypeScript's own blue is too close to the blue picked for Rust, which comes after it, so TypeScript moves.
    const { paints, classes } = languagePaints(
      [lang("TypeScript", "#3178c6"), { ...lang("Rust", "#3178c6"), colorChosen: true }],
      look(),
    );
    expect(paints).toEqual(["chart-1", "lang-1"]);
    expect(classes[0]?.values.light).toBe("#3178c6");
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
});

describe("the card's color classes", () => {
  test("are written for one mode on a fixed card and both on auto, and refuse a name or value that isn't plain", () => {
    const extras = [{ name: "lang-1", values: { light: "#123456", dark: "#abcdef" } }];
    const light = themeCss("signal", "light", extras);
    expect(light).toContain(".fill-lang-1{fill:#123456}");
    expect(light).not.toContain("#abcdef");
    expect(themeCss("signal", "auto", extras)).toMatch(
      /\.fill-lang-1\{fill:#123456\}.*@media \(prefers-color-scheme: dark\)\{[^@]*\.fill-lang-1\{fill:#abcdef\}/,
    );
    expect(() =>
      themeCss("signal", "light", [{ name: "x}body{", values: { light: "#123456", dark: "#123456" } }]),
    ).toThrow("isn't a plain class name");
    expect(() => themeCss("signal", "light", [{ name: "lang-1", values: { light: "red", dark: "#123456" } }])).toThrow(
      "#rrggbb",
    );
  });
});

/** `hex` mixed toward `to` (0 or 255) by `t`, as fitted() steps it. */
function mixed(hex: string, to: number, t: number): string {
  const channels = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
  return `#${channels
    .map((v) =>
      Math.round(v + (to - v) * t)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}
