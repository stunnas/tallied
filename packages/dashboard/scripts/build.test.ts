import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { COLOR_ROLES, colors, RADIUS, SPACE, TYPE_STYLES } from "@tallied/render-cards";
import { dashboardFonts, dashboardThemeCss, tailwindTheme } from "./build.ts";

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
});

describe("the built app.css", () => {
  const css = readFileSync(new URL("app.css", BUILT), "utf8");
  test("holds the token classes the page uses and none of Tailwind's default theme", () => {
    expect(css).toContain(".type-label-mono{");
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
