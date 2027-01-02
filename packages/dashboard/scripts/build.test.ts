import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import {
  CARD,
  COLOR_ROLES,
  colors,
  PRESETS,
  RADIUS,
  SPACE,
  TYPE_STYLES,
  tokenColor,
  tokenPx,
} from "@tallied/render-cards";
import { contrastRatio } from "../../../tokens/contrast.ts";
import { MARK } from "../src/mark.ts";
import {
  dashboardFonts,
  dashboardThemeCss,
  dashboardTokens,
  iconSvg,
  narrowMedia,
  number,
  percents,
  presetTints,
  ranged,
  roomyMedia,
  shadowCss,
  tailwindTheme,
  versionedPage,
} from "./build.ts";
import { buildVersion } from "./bundle.ts";

const BUILT = new URL("../../action/dist/dashboard/", import.meta.url);

/** `a` laid over `b` at `t` (0 to 1), both #rrggbb. */
const mix = (a: string, b: string, t: number) =>
  `#${[1, 3, 5]
    .map((i) =>
      Math.round(Number.parseInt(a.slice(i, i + 2), 16) * t + Number.parseInt(b.slice(i, i + 2), 16) * (1 - t)),
    )
    .map((v) => v.toString(16).padStart(2, "0"))
    .join("")}`;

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

  test("the Theme menu's pick wins over the system's: dark keeps light out, and light has its own block", () => {
    const css = dashboardThemeCss();
    expect(css).toContain('@media (prefers-color-scheme: light) {\n  :root:not([data-theme="dark"]) {');
    const picked = css.slice(css.indexOf(':root[data-theme="light"] {'));
    const values = colors("signal", "light");
    expect(picked).toContain("color-scheme: light;");
    for (const role of COLOR_ROLES) expect([role, picked.includes(`: ${values[role]};`)]).toEqual([role, true]);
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
      `--container-presets: ${rem("dashboard.presets-width")};`,
      `--container-preset-menu: ${rem("dashboard.preset-menu-width")};`,
      `--spacing-preset-list: ${rem("dashboard.preset-list-height")};`,
      `--spacing-thumb-width: ${rem("dashboard.thumb-width")};`,
      `--spacing-thumb-height: ${rem("dashboard.thumb-height")};`,
      "--segment-fill: 8%;",
      "--dimmed: 60%;",
      "--thumb-dimmed: 0.55;",
      "--backdrop-scrim: 82%;",
      "--action-divider: 30%;",
      "--removed-fill: 8%;",
      "--backdrop-glass-fill: 88%;",
      "--preset-chosen: 1.5;",
      "--preset-angle: 10deg;",
      `--spacing-preset-arc: ${rem("dashboard.preset-arc")};`,
      "--duration-base: 200ms;",
      "--ease-standard: cubic-bezier(0.2, 0, 0, 1);",
      "--ease-preset-pop: cubic-bezier(0.34, 1.4, 0.64, 1);",
      `--spacing-preset-row: ${rem("dashboard.preset-row")};`,
      `@media (width >= ${rem("dashboard.breakpoint-roomy")}) and (height >= ${rem("dashboard.studio-min-height")})`,
      `--color-action-fill: ${tokenColor("dashboard.action-fill")};`,
      `--color-action-text: ${tokenColor("dashboard.action-text")};`,
      "--shadow-2: var(--elevation-2);",
    ]) {
      expect([line, theme.includes(line)]).toEqual([line, true]);
    }
  });

  test("type-total, type-wordmark and type-layout-word, in the face and size their tokens give", () => {
    expect(theme).toMatch(
      /@utility type-total \{\n {2}font-family: var\(--font-display\);\n {2}font-size: clamp\(4rem, 12vw, 10\.5rem\);/,
    );
    expect(theme).toMatch(/@utility type-wordmark \{\n {2}font-family: var\(--font-display\);/);
    expect(theme).toMatch(
      /@utility type-layout-word \{\n {2}font-family: var\(--font-display\);\n {2}font-size: 1\.625rem;\n {2}line-height: 2rem;\n {2}font-weight: 700;/,
    );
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
      ".type-layout-word{",
      ".dimmed{",
      ".segment-track{",
      ".mark-removed{",
      ".thumb-dimmed{",
      ".fade-ends{",
      ".shadow-2{",
      ".bg-action-fill{",
      ".text-action-text{",
      "\\:w-presets{",
      "\\:max-w-preset-menu{",
      ".h-preset-list{",
      ".max-h-preset-list{",
      ".w-thumb-width{",
      ".h-thumb-height{",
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

test("a layout not chosen keeps 3:1 for its large text over the page with any preset's glow behind it", () => {
  const share = dashboardTokens().studio.dimmed / 100;
  // The glow (app.css stage-glow) is the accent at the token's share at its centre, above the page's top left, fading
  // out by 70% of its radius. The layout names sit at least halfway out (about 3-8% at 390, 900 and 1440 px), so more
  // than 45% of the token's share never reaches them. If the token or the gradient's shape changes, measure again.
  const glow = dashboardTokens().glow.accent;
  expect(glow).toBe(34);
  const shape = readFileSync(new URL("../src/app.css", import.meta.url), "utf8");
  // The accent's gradient whole, from its shape to its own fade-out stop.
  expect(shape).toMatch(
    /60rem 46rem at -10% -20%,\s*color-mix\(in srgb, var\(--stage-accent, var\(--accent\)\) var\(--glow-accent\), transparent\),\s*transparent 70%/,
  );
  const GLOW = (glow / 100) * 0.45;
  for (const mode of ["dark", "light"] as const) {
    const c = colors("signal", mode);
    const dimmed = mix(c["text.default"], c["surface.page"], share);
    for (const preset of PRESETS) {
      const behind = mix(colors(preset, mode).accent, c["surface.page"], GLOW);
      expect([mode, preset, contrastRatio(dimmed, behind) >= 3]).toEqual([mode, preset, true]);
    }
  }
});

test("each preset's tint is its colors' accent, play and page, in both schemes", () => {
  const tints = presetTints();
  expect(Object.keys(tints).sort()).toEqual([...PRESETS].sort());
  for (const preset of PRESETS) {
    for (const mode of ["dark", "light"] as const) {
      const c = colors(preset, mode);
      expect([preset, mode, tints[preset]?.[mode]]).toEqual([
        preset,
        mode,
        { accent: c.accent, play: c.play, page: c["surface.page"] },
      ]);
    }
  }
});

test("the primary action's text keeps the 6:1 the token file gives it on its fill", () => {
  expect(
    contrastRatio(tokenColor("dashboard.action-text"), tokenColor("dashboard.action-fill")),
  ).toBeGreaterThanOrEqual(6);
});

test("over an animated background, quiet text keeps 4.5:1 and a dimmed layout and the chosen name 3:1, even over white or black", () => {
  // A background's brightest pixel can be any color, brighter than its preset's own (Faulty terminal's glow is), so the
  // bound is white behind the light text of dark mode and black behind the dark text of light mode, wholly behind a
  // letter, under the page color at the token's amount. The chosen preset's name is its accent, at a heading's size.
  const scrim = dashboardTokens().studio["backdrop-scrim"] / 100;
  const share = dashboardTokens().studio.dimmed / 100;
  for (const mode of ["dark", "light"] as const) {
    const page = colors("signal", mode);
    const behind = mix(page["surface.page"], mode === "dark" ? "#ffffff" : "#000000", scrim);
    const dimmed = mix(page["text.default"], page["surface.page"], share);
    expect([mode, contrastRatio(page["text.muted"], behind) >= 4.5]).toEqual([mode, true]);
    expect([mode, contrastRatio(dimmed, behind) >= 3]).toEqual([mode, true]);
    for (const preset of PRESETS) {
      expect([mode, preset, contrastRatio(colors(preset, mode).accent, behind) >= 3]).toEqual([mode, preset, true]);
    }
  }
});

test("Review and save's marks keep their text at 4.5:1 in both modes", () => {
  // Removed words and values: the text color on the text color at removed-fill's share over the card. Added lines: the
  // text color, and their numbers the muted one, on the accent's soft fill; an added word, the page color on the
  // accent; a setting's new value, the accent ink on the soft fill.
  const share = dashboardTokens().studio["removed-fill"] / 100;
  for (const mode of ["dark", "light"] as const) {
    const c = colors("signal", mode);
    const pairs = {
      removed: [c["text.default"], mix(c["text.default"], c["surface.card"], share)],
      "added line": [c["text.default"], c["accent-soft"]],
      "added line's number": [c["text.muted"], c["accent-soft"]],
      "added word": [c["surface.page"], c.accent],
      "new value": [c["accent-ink"], c["accent-soft"]],
    } as const;
    for (const [name, [text, fill]] of Object.entries(pairs)) {
      expect([mode, name, contrastRatio(text, fill) >= 4.5]).toEqual([mode, name, true]);
    }
  }
});

test("a ranged token outside its range stops the build", () => {
  expect(ranged("x", 150, 100, 200)).toBe(150);
  expect(() => ranged("x", 99, 100, 200)).toThrow("x isn't from 100 to 200.");
  expect(() => ranged("x", "150", 100, 200)).toThrow("x isn't a number.");
});

test("the roomy media query is the roomy breakpoint, and the studio's script carries it", () => {
  expect(roomyMedia()).toBe(`(width >= ${tokenPx("dashboard.breakpoint-roomy") / 16}rem)`);
  expect(readFileSync(new URL("studio.js", BUILT), "utf8")).toContain(roomyMedia());
});

test("theme.css has Signal's shadow steps for each mode, from the token file", () => {
  const css = dashboardThemeCss();
  for (const mode of ["dark", "light"] as const) {
    for (const step of ["1", "2", "3"] as const)
      expect(css).toContain(`--elevation-${step}: ${shadowCss(mode, step)};`);
  }
  expect(shadowCss("dark", "2")).toBe("0px 4px 12px 0px rgb(0 0 0 / 0.5)");
});

describe("each release's files, by version", () => {
  const page = readFileSync(new URL("index.html", BUILT), "utf8");
  const app = readFileSync(new URL("app.js", BUILT), "utf8");
  const versionOf = (text: string, name: string) =>
    [...text.matchAll(new RegExp(`${name.replaceAll(".", "\\.")}\\?v=([0-9a-f]{12})`, "g"))].map((m) => m[1]);

  test("index.html asks for its scripts by the version app.js imports them by, and its style sheets by theirs", () => {
    const scripts = [...versionOf(page, "app.js"), ...versionOf(page, "shared.js")];
    expect(scripts).toHaveLength(2);
    // The page's preload of shared.js is the very address app.js imports, so it's fetched once.
    expect(new Set([...scripts, ...versionOf(app, "shared.js")]).size).toBe(1);
    for (const sheet of ["app.css", "theme.css", "fonts.css", "icon.svg"])
      expect([sheet, versionOf(page, sheet).length]).toEqual([sheet, 1]);
    expect(page).not.toMatch(/(href|src)="[a-z]+\.(js|css)"/);
  });

  test("every script asks for the others by the same version", () => {
    const versions = new Set<string>();
    for (const file of ["app.js", "shared.js", "settings.js", "studio.js", "help.js", "backdrop.js", "controls.js"]) {
      const text = readFileSync(new URL(file, BUILT), "utf8");
      for (const name of ["shared.js", "settings.js", "studio.js", "help.js", "backdrop.js", "controls.js"])
        for (const version of versionOf(text, name)) versions.add(version ?? "");
      // No import of a fixed name without its version.
      expect([file, text.match(/"\.\/(shared|settings|studio|help|backdrop|controls)\.js"/)]).toEqual([file, null]);
    }
    expect(versions.size).toBe(1);
  });

  test("settings.js asks for the studio's chunk on demand only, for the Cards section's preview", () => {
    const settings = readFileSync(new URL("settings.js", BUILT), "utf8");
    expect(settings).toMatch(/import\(\s*["']\.\/studio\.js\?v=/);
    expect(settings).not.toMatch(/(?:from|import)\s*["']\.\/studio\.js/);
  });

  test("a page that doesn't load a file once fails the build", () => {
    const sheets = new Map([["app.css", "a{}"]]);
    expect(() => versionedPage('<script src="app.js"></script>', "abc", sheets)).toThrow(/shared\.js once, not 0/);
    const twice =
      '<link rel="modulepreload" href="shared.js"><script src="app.js"></script><script src="app.js"></script>';
    expect(() => versionedPage(twice, "abc", sheets)).toThrow(/app\.js once, not 2/);
  });

  test("the icon is asked for by version, with the style sheets", () => {
    expect(versionOf(page, "icon.svg")).toEqual(versionOf(page, "app.css"));
  });

  test("a build's version is the same for the same files, and changes with them", () => {
    const version = buildVersion(["a", "b"]);
    expect(version).toMatch(/^[0-9a-f]{12}$/);
    expect(buildVersion(["a", "b"])).toBe(version);
    expect(buildVersion(["a", "c"])).not.toBe(version);
    expect(buildVersion(["ab"])).not.toBe(buildVersion(["a", "b"]));
  });
});
