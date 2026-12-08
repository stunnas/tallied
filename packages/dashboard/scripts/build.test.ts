import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { CARD, COLOR_ROLES, colors, RADIUS, SPACE, TYPE_STYLES, tokenColor, tokenPx } from "@tallied/render-cards";
import { MARK } from "../src/mark.ts";
import { dashboardFonts, dashboardThemeCss, iconSvg, narrowMedia, number, percents, tailwindTheme } from "./build.ts";

const BUILT = new URL("../../action/dist/dashboard/", import.meta.url);

describe("dashboardThemeCss", () => {
  test("sets every color role to Signal's color, dark first and light under prefers-color-scheme", () => {
    const css = dashboardThemeCss();
    const [dark = "", light = ""] = css.split("@media (prefers-color-scheme: light)");
    for (const [mode, block] of [
      ["dark", dark],
      ["light", light],
    ] as const) {
      const values = colors("signal", mode);
      for (const role of COLOR_ROLES)
        expect([mode, role, block.includes(`: ${values[role]};`)]).toEqual([mode, role, true]);
    }
    expect(css).toContain("--page:");
    expect(css).toContain("--chart-3:");
  });
});

describe("tailwindTheme", () => {
  const theme = tailwindTheme();
  test("spacing and radius are the token scales, in rem", () => {
    for (const [step, px] of Object.entries(SPACE)) expect(theme).toContain(`--spacing-${step}: ${px / 16}rem;`);
    expect(theme).toContain(`--radius-lg: ${RADIUS.lg / 16}rem;`);
    expect(theme).not.toMatch(/--spacing:/);
  });

  test("a type-* utility for every type style", () => {
    for (const style of TYPE_STYLES) expect(theme).toContain(`@utility type-${style} {`);
  });

  test("the dashboard group's sizes, breakpoints, colors and amounts, from the token file", () => {
    const rem = (path: string) => `${tokenPx(path) / 16}rem`;
    for (const line of [
      `--breakpoint-wide: ${rem("dashboard.breakpoint-wide")};`,
      `--breakpoint-roomy: ${rem("dashboard.breakpoint-roomy")};`,
      `--container-page: ${rem("dashboard.page-width")};`,
      `--container-card: ${CARD.widths.wide / 16}rem;`,
      `--container-card-narrow: ${CARD.widths.narrow / 16}rem;`,
      `--spacing-touch: ${rem("dashboard.touch")};`,
      `--spacing-mark: ${rem("dashboard.mark-size")};`,
      `--color-mark-square: ${tokenColor("dashboard.mark-square")};`,
      "--color-status-fresh: var(--chart-3);",
      `--container-trophy-tile: ${rem("dashboard.trophy-tile-width")};`,
      `--spacing-trophy-grid: ${rem("dashboard.trophy-grid-height")};`,
      "--unearned-grayscale: 0.6;",
      "--glass-fill: 62%;",
      "--selected-mix: 14%;",
    ]) {
      expect([line, theme.includes(line)]).toEqual([line, true]);
    }
  });

  test("type-total and type-wordmark, in the face their tokens name", () => {
    expect(theme).toMatch(
      /@utility type-total \{\n {2}font-family: var\(--font-display\);\n {2}font-size: clamp\(4rem, 12vw, 10\.5rem\);/,
    );
    expect(theme).toMatch(/@utility type-wordmark \{\n {2}font-family: var\(--font-display\);/);
  });

  test("the narrow cards' media query is the wide breakpoint, and the bundle carries it", () => {
    expect(narrowMedia()).toBe(`(width < ${tokenPx("dashboard.breakpoint-wide") / 16}rem)`);
    expect(readFileSync(new URL("app.js", BUILT), "utf8")).toContain(narrowMedia());
  });
});

describe("the built app.css", () => {
  const css = readFileSync(new URL("app.css", BUILT), "utf8");
  test("holds the token classes the page uses and none of Tailwind's default theme", () => {
    // Tailwind writes no rule, and no error, for a class it can't resolve: each token class the page uses is here.
    for (const selector of [
      ".type-label-mono{",
      ".type-total{",
      ".type-wordmark{",
      ".max-w-page{",
      ".max-w-problem{",
      ".h-touch{",
      ".size-round{",
      ".size-mark{",
      ".fill-mark-square{",
      ".stroke-mark-stroke{",
      ".stroke-mark-strike{",
      ".fill-mark-strike{",
      ".bg-status-fresh{",
      ".bg-status-stale{",
      ".glass{",
      ".stage-glow{",
      ".unearned{",
      "wide\\:max-h-trophy-grid{",
      "wide\\:basis-auto{",
      "\\:selected[aria-current=page]{",
      "@media (min-width:54rem)",
      "@media (min-width:72rem)",
    ]) {
      expect([selector, css.includes(selector)]).toEqual([selector, true]);
    }
    // Only the header's mark uses mark classes: its tallies take the stroke color, never the square's, where they'd vanish.
    expect(css).not.toContain(".stroke-mark-square{");
    // The selected nav link's fill is set only where color-mix works, with no solid text-colored fallback.
    expect(css).toContain("background:var(--selected-fill,transparent)");
    // Likewise glass's edge, which falls back to the border color rather than the full accent.
    const guarded = /@supports \(color:color-mix\(in srgb, red, red\)\)\{:root\{([^}]*)\}\}/.exec(css)?.[1] ?? "";
    expect(guarded).toContain("--selected-fill:color-mix(");
    expect(guarded).toContain("--glass-edge-color:color-mix(");
    expect(css).toContain("border:1px solid var(--glass-edge-color,var(--border))");
    expect(css).not.toMatch(/--selected-fill:var\(--text\)|--glass-edge-color:var\(--accent\)/);
    expect(css).not.toMatch(/--color-(?:red|blue|gray|slate)-|oklch\(|--spacing:|--text-xs/);
  });
});

describe("dashboardFonts", () => {
  test("Signal's three faces, each one variable file with its weight range and license", () => {
    const fonts = dashboardFonts();
    expect(fonts.map((f) => f.family)).toEqual(["Bricolage Grotesque", "Geist", "Geist Mono"]);
    for (const font of fonts) {
      expect(font.weights).toMatch(/^\d+ \d+$/);
      expect(font.license.endsWith("OFL.txt")).toBe(true);
    }
  });
});

describe("the dashboard group's checks", () => {
  test("a percent from 0 to 100 and a number pass; anything else names the token", () => {
    expect(percents("tallied.glow", { accent: 34 }, ["accent"] as const)).toEqual({ accent: 34 });
    expect(() => percents("tallied.glow", { accent: 140 }, ["accent"] as const)).toThrow(
      "tallied.glow.accent isn't a percent.",
    );
    expect(() => percents("tallied.glass", undefined, ["fill"] as const)).toThrow(
      "tallied.glass.fill isn't a percent.",
    );
    expect(number("tallied.fluid", 12)).toBe(12);
    expect(() => number("tallied.fluid", "12vw")).toThrow("tallied.fluid isn't a number.");
  });
});

describe("iconSvg", () => {
  test("the header draws the full cut, so it's larger than the small cut's 24px (mark.ts)", () => {
    expect(tokenPx("dashboard.mark-size")).toBeGreaterThan(24);
  });

  test("draws the shared mark in the token file's mark colors", () => {
    const icon = iconSvg();
    expect(icon).toContain(`viewBox="${MARK.viewBox}"`);
    expect(icon).toContain(`d="${MARK.stroke.d}"`);
    expect(icon).toContain(`fill="${tokenColor("dashboard.mark-square")}"`);
    expect(icon).toContain(`stroke="${tokenColor("dashboard.mark-stroke")}"`);
    expect(icon).toContain(`stroke="${tokenColor("dashboard.mark-strike")}"`);
    expect(icon.match(/<line /g)).toHaveLength(MARK.tallies.lines.length + 1);
    // The tallies are drawn in the stroke color: in the square's color they'd vanish into it.
    expect(icon).toContain(
      `<g stroke="${tokenColor("dashboard.mark-stroke")}" stroke-width="${MARK.tallies.width}" stroke-linecap="round">`,
    );
    expect(icon).not.toContain(`stroke="${tokenColor("dashboard.mark-square")}"`);
    expect(icon).toContain(
      `<circle cx="${MARK.stop.cx}" cy="${MARK.stop.cy}" r="${MARK.stop.r}" fill="${tokenColor("dashboard.mark-strike")}"/>`,
    );
  });

  test("is the file the build ships", () => {
    expect(readFileSync(new URL("icon.svg", BUILT), "utf8")).toBe(iconSvg());
  });
});
