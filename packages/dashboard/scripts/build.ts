// Builds the dashboard for the browser: the files the Action ships in dist/dashboard/ and each run publishes at
// /dashboard/ (site-index.html at the site's root). The Action's build (packages/action/scripts/build.ts) calls it,
// writes the files and their SHA-256s, and collects the notices of the npm packages bundled into its scripts.
//
// - index.html: the page, as written in packages/dashboard/index.html.
// - app.js: src/main.tsx and what it imports, minified, for the browser, in production mode; studio.js, the Card
//   studio's code (the card renderer and HarfBuzz), which app.js loads only when the studio opens; settings.js,
//   Settings with tallied.yml's reader, the Overview's Approve and run and Help's read of tallied.yml, loaded when
//   Settings opens or the Overview or Help opens while someone is signed in; help.js, Help's topics, loaded when Help opens; backdrop.js,
//   the animated backgrounds, fetched the first time one is shown (CRT warp, by default); shared.js, the code app.js
//   shares with them; and controls.js, the menus and popovers the studio and Settings share (scripts/bundle.ts says
//   how each is told apart).
// - fonts/<sha256>.txt: every font file render-cards ships, in base64, for the Card studio to draw any preset with.
// - logos/<sha256>.json: every language logo render-cards ships, one file each, for the Card studio; a run publishes
//   only those of its data file's languages. The page's scripts carry none of them.
// - app.css: Tailwind, compiled from src/app.css with a theme made from the token file (tailwindTheme below), with
//   only the classes src/ uses, minified.
// - theme.css: Signal's colors and shadow steps as CSS variables, dark first, light under prefers-color-scheme: light,
//   and the Theme menu's pick (data-theme) over either.
// - icon.svg: the browser tab's icon, the Tallied mark in the token file's mark colors.
// - site-index.html: the page a run publishes at the site's root, index.html there, which opens the dashboard, so the
//   site's own address leads somewhere.
// - fonts.css: Signal's three faces, the files render-cards keeps (unchanged, under the SIL Open Font License),
//   embedded as data: URLs, so the page loads nothing from anywhere but its own site.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { compile, optimize } from "@tailwindcss/node";
import { Scanner } from "@tailwindcss/oxide";
import { CARD_PRESETS } from "@tallied/core";
import {
  CARD,
  COLOR_ROLES,
  type ColorRole,
  colorRole,
  colors,
  FAMILY_TOKEN,
  type FaceRole,
  faceFamilies,
  faceRoleOf,
  type Mode,
  RADIUS,
  SPACE,
  STYLES,
  TYPE_STYLES,
  tokenColor,
  tokenExtensions,
  tokenPx,
  tokenValue,
} from "@tallied/render-cards";
import { markColors } from "@tallied/render-cards/mark-colors";
import { MARK } from "../src/mark.ts";
import { buildVersion, bundle, FONTS, fontManifest, shippedFonts, shippedLogos } from "./bundle.ts";

const ROOT = join(import.meta.dir, "..", "..", "..");
const PACKAGE = join(ROOT, "packages", "dashboard");
const SOURCE = join(PACKAGE, "src");

/** The dashboard's look: the Signal preset. */
const PRESET = "signal";

/** Roles whose short name differs from the token's: the others drop nothing ("chart.3" → chart-3). */
const SHORT: Partial<Record<ColorRole, string>> = {
  "surface.page": "page",
  "surface.card": "card",
  "border.subtle": "border",
  "text.default": "text",
  "text.muted": "muted",
};
/** A role's CSS variable, as the page and Tailwind's colors use it: "surface.page" → --page, "chart.3" → --chart-3. */
const variable = (role: ColorRole) => `--${SHORT[role] ?? role.replace(".", "-")}`;

/** Each face Signal uses: its family, file, weight range and license, from render-cards' fonts/fonts.json. */
export function dashboardFonts(): { family: string; file: string; weights: string; license: string }[] {
  const manifest = fontManifest();
  const families = faceFamilies(PRESET);
  return [...new Set((["display", "text", "mono"] as const).map((role) => families[role]))].map((family) => {
    const entry = manifest[family];
    const face = entry?.files[0];
    const wght = face?.axes?.wght;
    if (entry === undefined || face === undefined || wght === undefined || entry.files.length !== 1) {
      throw new Error(`fonts.json has no single variable file for ${family}.`);
    }
    return {
      family,
      file: join(FONTS, entry.folder, face.file),
      weights: `${wght[0]} ${wght[wght.length - 1]}`,
      license: join(FONTS, entry.folder, entry.license.file),
    };
  });
}

/** The shadow steps the dashboard uses: resting, raised (menus, popovers) and floating (dialogs). */
const SHADOWS = ["1", "2", "3"] as const;

/** Signal's shadow step `step` in `mode`, as CSS: its offsets, blur, spread and color with its alpha. */
export function shadowCss(mode: Mode, step: (typeof SHADOWS)[number]): string {
  const at = `theme.${PRESET}.${mode}.shadow.${step}.$value`;
  const px = (part: string) => `${number(`${at}.${part}`, tokenValue(`${at}.${part}.value`))}px`;
  const hex = tokenValue(`${at}.color.hex`);
  const alpha = number(`${at}.color.alpha`, tokenValue(`${at}.color.alpha`) ?? 1);
  if (typeof hex !== "string" || !/^#[0-9a-f]{6}$/i.test(hex)) throw new Error(`${at}.color.hex isn't a color.`);
  const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
  return `${px("offsetX")} ${px("offsetY")} ${px("blur")} ${px("spread")} rgb(${r} ${g} ${b} / ${alpha})`;
}

function variables(mode: Mode, indent: string): string {
  const values = colors(PRESET, mode);
  return [
    ...COLOR_ROLES.map((role) => `${indent}${variable(role)}: ${values[role]};`),
    ...SHADOWS.map((step) => `${indent}--elevation-${step}: ${shadowCss(mode, step)};`),
  ].join("\n");
}

export function dashboardThemeCss(): string {
  return (
    "/* Signal's colors and shadows, from tokens/tallied.tokens.json. Written by packages/dashboard/scripts/build.ts.\n" +
    "   Dark, or light where the system asks for it, unless the header's Theme menu picked one (data-theme). */\n" +
    `:root {\n  color-scheme: dark;\n${variables("dark", "  ")}\n}\n\n` +
    `@media (prefers-color-scheme: light) {\n  :root:not([data-theme="dark"]) {\n    color-scheme: light;\n${variables("light", "    ")}\n  }\n}\n\n` +
    `:root[data-theme="light"] {\n  color-scheme: light;\n${variables("light", "  ")}\n}\n`
  );
}

export function fontsCss(): string {
  const faces = dashboardFonts().map(({ family, file, weights }) => {
    const data = readFileSync(file).toString("base64");
    return `@font-face {\n  font-family: "${family}";\n  font-weight: ${weights};\n  font-display: swap;\n  src: url("data:font/ttf;base64,${data}") format("truetype");\n}`;
  });
  return `/* Signal's faces, unchanged, under the SIL Open Font License 1.1 (THIRD-PARTY-LICENSES.txt). */\n${faces.join("\n\n")}\n`;
}

const rem = (px: number) => `${px / 16}rem`;
/** A token key as a CSS name: "trophyGrid" → "trophy-grid". */
const kebab = (name: string) => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
const STACK: Record<FaceRole, string> = {
  display: "system-ui, sans-serif",
  text: "system-ui, sans-serif",
  mono: "ui-monospace, monospace",
};

/** Each of `keys` as a percent, 0 to 100, from a token group's $extensions; `where` names it in the error. */
export const percents = <K extends string>(where: string, value: unknown, keys: readonly K[]): Record<K, number> =>
  Object.fromEntries(
    keys.map((key) => {
      const n = (value as Readonly<Record<string, unknown>> | undefined)?.[key];
      if (typeof n !== "number" || n < 0 || n > 100) throw new Error(`${where}.${key} isn't a percent.`);
      return [key, n];
    }),
  ) as Record<K, number>;
/** A number from the token file that must lie from `min` to `max`; `where` names it in the error. */
export const ranged = (where: string, value: unknown, min: number, max: number): number => {
  const n = number(where, value);
  if (n < min || n > max) throw new Error(`${where} isn't from ${min} to ${max}.`);
  return n;
};
export const number = (where: string, value: unknown): number => {
  if (typeof value !== "number") throw new Error(`${where} isn't a number.`);
  return value;
};

/** A dashboard text style that isn't one of the type scale's: its face role, size, line height and weight. */
function textStyle(name: string) {
  return {
    face: faceRoleOf(`dashboard.${name}.font-family`),
    size: tokenPx(`dashboard.${name}.font-size`),
    lineHeight: tokenPx(`dashboard.${name}.line-height`),
    weight: number(`${name}.font-weight`, tokenValue(`dashboard.${name}.font-weight.$value`)),
  };
}

/** The dashboard's component tokens (the token file's dashboard group): px, percents, colors, color roles and face
 * roles. */
export function dashboardTokens() {
  const d = (name: string) => tokenPx(`dashboard.${name}`);
  const ext = tokenExtensions("dashboard");
  const total = tokenExtensions("dashboard.total");
  const status = ext["tallied.status"] as Readonly<Record<string, unknown>> | undefined;
  const help = ext["tallied.help"] as Readonly<Record<string, unknown>> | undefined;
  const studioExt = (ext["tallied.studio"] ?? {}) as Readonly<Record<string, unknown>>;
  return {
    layout: {
      page: d("page-width"),
      problem: d("problem-width"),
      languageName: d("language-name-width"),
      groupList: d("group-list-width"),
      heroFigures: d("hero-figures-width"),
      heroFiguresMin: d("hero-figures-min-width"),
      factsMin: d("facts-min-width"),
      card: CARD.widths.wide,
      cardNarrow: CARD.widths.narrow,
      trophyTile: d("trophy-tile-width"),
      presets: d("presets-width"),
      helpContents: d("help-contents-width"),
      helpOutline: d("help-outline-width"),
      presetMenu: d("preset-menu-width"),
      menu: d("menu-width"),
    },
    controls: {
      touch: d("touch"),
      tab: d("tab-height"),
      round: d("round-button"),
      trophyGrid: d("trophy-grid-height"),
      presetList: d("preset-list-height"),
      presetRow: d("preset-row"),
      presetArc: d("preset-arc"),
      thumbWidth: d("thumb-width"),
      thumbHeight: d("thumb-height"),
      shapeWavesCell: d("shape-waves-cell"),
    },
    trophies: percents("tallied.trophies", ext["tallied.trophies"], ["unearned-grayscale"] as const),
    studio: percents("tallied.studio", ext["tallied.studio"], [
      "segment-fill",
      "dimmed",
      "thumb-dimmed",
      "backdrop-scrim",
      "action-divider",
      "removed-fill",
      "backdrop-glass-fill",
    ] as const),
    // The chosen preset's size on the wheel, a percent of the heading style's: larger, so it's past 100.
    presetChosen: ranged("tallied.studio.preset-chosen", studioExt["preset-chosen"], 100, 200),
    // How far each of the wheel's rows tilts back from the last, in degrees.
    presetAngle: ranged("tallied.studio.preset-angle", studioExt["preset-angle"], 5, 30),
    // The frames a second CRT warp and Shape waves draw at most (the other two draw every refresh).
    backdropFps: ranged("tallied.studio.backdrop-fps", studioExt["backdrop-fps"], 15, 60),
    breakpoints: { wide: d("breakpoint-wide"), roomy: d("breakpoint-roomy") },
    studioMinHeight: d("studio-min-height"),
    studioMinHeightWide: d("studio-min-height-wide"),
    helpMinHeight: d("help-min-height"),
    settingsMinHeight: d("settings-min-height"),
    presetWheelStep: d("preset-wheel-step"),
    presetPop: cubicBezier("dashboard.preset-pop"),
    glass: { ...percents("tallied.glass", ext["tallied.glass"], ["fill", "edge"] as const), blur: d("glass-blur") },
    glow: percents("tallied.glow", ext["tallied.glow"], ["accent", "play", "total"] as const),
    selected: number("tallied.selected", ext["tallied.selected"]),
    mark: markColors(),
    markSize: d("mark-size"),
    action: {
      fill: tokenColor("dashboard.action-fill"),
      text: tokenColor("dashboard.action-text"),
    },
    status: {
      fresh: colorRole("tallied.status.fresh", status?.fresh),
      stale: colorRole("tallied.status.stale", status?.stale),
    },
    help: {
      warn: colorRole("tallied.help.warn", help?.warn),
      ...percents("tallied.help", help, ["catch-up-fill"] as const),
    },
    total: {
      face: faceRoleOf("dashboard.total.font-family"),
      min: d("total.font-size-min"),
      max: d("total.font-size-max"),
      fluid: number("tallied.fluid", total["tallied.fluid"]),
      weight: number("total.font-weight", tokenValue("dashboard.total.font-weight.$value")),
      leading: number("tallied.line-height-ratio", total["tallied.line-height-ratio"]),
      tracking: number("tallied.letter-spacing-em", total["tallied.letter-spacing-em"]),
      glow: d("total-glow-blur"),
    },
    wordmark: textStyle("wordmark"),
    layoutWord: textStyle("layout-word"),
  };
}

/** The media query below the wide breakpoint, where the page is a phone's and shows the narrow cards. */
export const narrowMedia = () => `(width < ${rem(dashboardTokens().breakpoints.wide)})`;

/**
 * What the page's script gets from the build (src/env.d.ts): the media queries, the logos' list, the wheel's step,
 * each preset's tint, the menus' offsets from the space scale, and the animated backgrounds' frame rate and Shape
 * waves' cell.
 */
export function pageConstants(logos: Readonly<Record<string, string>>): Record<string, string | number> {
  return {
    NARROW_MEDIA: narrowMedia(),
    ROOMY_MEDIA: roomyMedia(),
    LOGO_FILES: JSON.stringify(logos),
    PRESET_WHEEL_STEP: dashboardTokens().presetWheelStep,
    PRESET_TINTS: JSON.stringify(presetTints()),
    MENU_OFFSET: SPACE[4],
    MENU_EDGE: SPACE[5],
    BACKDROP_FPS: dashboardTokens().backdropFps,
    SHAPE_WAVES_CELL: dashboardTokens().controls.shapeWavesCell,
  };
}

/** Each preset's accent, play and page colors in each scheme, which an animated background takes on the Overview. */
export function presetTints(): Record<string, Record<Mode, { accent: string; play: string; page: string }>> {
  const tint = (preset: (typeof CARD_PRESETS)[number], mode: Mode) => {
    const c = colors(preset, mode);
    return { accent: c.accent, play: c.play, page: c["surface.page"] };
  };
  return Object.fromEntries(
    CARD_PRESETS.map((preset) => [preset, { light: tint(preset, "light"), dark: tint(preset, "dark") }]),
  );
}

/** The motion steps the page uses: the token file's durations and easings. */
const MOTION_DURATIONS = ["fast", "base", "slow"] as const;
const MOTION_EASES = ["standard", "enter", "exit"] as const;

/** A duration token's milliseconds. */
function milliseconds(path: string): number {
  const value = tokenValue(`${path}.$value`) as { value?: unknown; unit?: unknown } | undefined;
  if (typeof value?.value !== "number" || value.unit !== "ms") throw new Error(`${path} isn't a duration in ms.`);
  return value.value;
}

/** A cubicBezier token's four numbers. */
function cubicBezier(path: string): readonly number[] {
  const value = tokenValue(`${path}.$value`);
  if (!Array.isArray(value) || value.length !== 4 || !value.every((n) => typeof n === "number")) {
    throw new Error(`${path} isn't a cubic Bézier.`);
  }
  return value;
}

/** The media query from the roomy breakpoint, where the Card studio shows its preset column and Help its three columns. */
export const roomyMedia = () => `(width >= ${rem(dashboardTokens().breakpoints.roomy)})`;

/**
 * Tailwind's theme, made from the token file, with Tailwind's own default theme left out: colors are the theme.css
 * variables (so they follow light and dark), spacing is the space scale (p-5 is space.5, 16px), rounded-* the radius
 * scale, font-* the preset's three faces, and type-* each type style whole. The dashboard group adds the page's
 * layout sizes (max-w-page, h-touch), its two breakpoints (wide, where the page stops being a phone's, and roomy,
 * where its parts sit side by side), the mark's colors and size, the status dot's colors, the Trophies tab's tile
 * width and grid height, the Card studio's sizes (w-presets, max-w-preset-menu, min-w-menu, h-preset-list,
 * w-thumb-width, h-thumb-height, and the wheel's --spacing-preset-row and --spacing-preset-arc), the primary action's
 * colors (bg-action-fill, text-action-text), the glass, glow, selected-link, unearned-trophy, studio and background
 * amounts, the motion tokens' durations and easings (--duration-*, --ease-*, and the wheel's --ease-preset-pop), and
 * type-total, type-wordmark and type-layout-word; shadow-1 to shadow-3 are Signal's shadow steps, as theme.css
 * variables that follow light and dark; Help's warning color (border-help-warn) and catch-up fill; and the studio-fit,
 * help-fit and settings-fit variants apply where the Card studio, Help and Settings fit the window.
 */
export function tailwindTheme(): string {
  const families = faceFamilies(PRESET);
  const t = dashboardTokens();
  const lines = [
    "@theme inline {",
    ...COLOR_ROLES.map((role) => `  --color${variable(role).slice(1)}: var(${variable(role)});`),
    "  --color-transparent: transparent;",
    ...Object.entries(t.mark).map(([part, value]) => `  --color-mark-${part}: ${value};`),
    ...Object.entries(t.action).map(([part, value]) => `  --color-action-${part}: ${value};`),
    ...SHADOWS.map((step) => `  --shadow-${step}: var(--elevation-${step});`),
    ...Object.entries(t.status).map(([state, role]) => `  --color-status-${state}: var(${variable(role)});`),
    `  --color-help-warn: var(${variable(t.help.warn)});`,
    "  --spacing-0: 0;",
    ...Object.entries(SPACE).map(([step, px]) => `  --spacing-${step}: ${rem(px)};`),
    ...Object.entries(t.controls).map(([name, px]) => `  --spacing-${kebab(name)}: ${rem(px)};`),
    `  --spacing-mark: ${rem(t.markSize)};`,
    ...Object.entries(t.layout).map(([name, px]) => `  --container-${kebab(name)}: ${rem(px)};`),
    ...Object.entries(RADIUS).map(([name, px]) => `  --radius-${name}: ${name === "full" ? "9999px" : rem(px)};`),
    ...(Object.keys(STACK) as FaceRole[]).map(
      (role) => `  --font-${FAMILY_TOKEN[role]}: "${families[role]}", ${STACK[role]};`,
    ),
    ...Object.entries(t.breakpoints).map(([name, px]) => `  --breakpoint-${name}: ${rem(px)};`),
    "}",
    ":root {",
    `  --glass-fill: ${t.glass.fill}%;`,
    `  --glass-edge: ${t.glass.edge}%;`,
    `  --glass-blur: ${rem(t.glass.blur)};`,
    `  --glow-accent: ${t.glow.accent}%;`,
    `  --glow-play: ${t.glow.play}%;`,
    `  --glow-total: ${t.glow.total}%;`,
    `  --selected-mix: ${t.selected}%;`,
    `  --unearned-grayscale: ${t.trophies["unearned-grayscale"] / 100};`,
    `  --segment-fill: ${t.studio["segment-fill"]}%;`,
    `  --dimmed: ${t.studio.dimmed}%;`,
    `  --thumb-dimmed: ${t.studio["thumb-dimmed"] / 100};`,
    `  --backdrop-scrim: ${t.studio["backdrop-scrim"]}%;`,
    `  --preset-chosen: ${t.presetChosen / 100};`,
    `  --preset-angle: ${t.presetAngle}deg;`,
    `  --action-divider: ${t.studio["action-divider"]}%;`,
    `  --removed-fill: ${t.studio["removed-fill"]}%;`,
    `  --backdrop-glass-fill: ${t.studio["backdrop-glass-fill"]}%;`,
    `  --help-catch-up-fill: ${t.help["catch-up-fill"]}%;`,
    ...MOTION_DURATIONS.map((step) => `  --duration-${step}: ${milliseconds(`duration.${step}`)}ms;`),
    ...MOTION_EASES.map((name) => `  --ease-${name}: cubic-bezier(${cubicBezier(`ease.${name}`).join(", ")});`),
    `  --ease-preset-pop: cubic-bezier(${t.presetPop.join(", ")});`,
    "}",
    // The studio fits the window, with no page scroll, where the window is past the wide breakpoint and tall enough:
    // taller below the roomy breakpoint, where the preset button and the toggles take more height.
    "@custom-variant studio-fit {",
    `  @media (width >= ${rem(t.breakpoints.roomy)}) and (height >= ${rem(t.studioMinHeight)}) {`,
    "    @slot;",
    "  }",
    `  @media (width >= ${rem(t.breakpoints.wide)}) and (width < ${rem(t.breakpoints.roomy)}) and (height >= ${rem(t.studioMinHeightWide)}) {`,
    "    @slot;",
    "  }",
    "}",
    // Settings fits the window past the wide breakpoint, where tall enough: its open section scrolls on its own.
    "@custom-variant settings-fit {",
    `  @media (width >= ${rem(t.breakpoints.wide)}) and (height >= ${rem(t.settingsMinHeight)}) {`,
    "    @slot;",
    "  }",
    "}",
    // Help fits the window, its columns scrolling on their own, where it's roomy and tall enough for them.
    "@custom-variant help-fit {",
    `  @media (width >= ${rem(t.breakpoints.roomy)}) and (height >= ${rem(t.helpMinHeight)}) {`,
    "    @slot;",
    "  }",
    "}",
    ...TYPE_STYLES.map((style) => {
      const s = STYLES[style];
      return [
        `@utility type-${style} {`,
        `  font-family: var(--font-${FAMILY_TOKEN[s.role]});`,
        `  font-size: ${rem(s.size)};`,
        `  line-height: ${rem(s.lineHeight)};`,
        `  font-weight: ${s.weight};`,
        `  letter-spacing: ${s.letterSpacing === 0 ? "normal" : `${s.letterSpacing / s.size}em`};`,
        "}",
      ].join("\n");
    }),
    [
      "@utility type-total {",
      `  font-family: var(--font-${FAMILY_TOKEN[t.total.face]});`,
      `  font-size: clamp(${rem(t.total.min)}, ${t.total.fluid}vw, ${rem(t.total.max)});`,
      `  font-weight: ${t.total.weight};`,
      `  line-height: ${t.total.leading};`,
      `  letter-spacing: ${t.total.tracking}em;`,
      `  text-shadow: 0 0 ${rem(t.total.glow)} color-mix(in srgb, var(--accent) var(--glow-total), transparent);`,
      "}",
    ].join("\n"),
    ...(
      [
        ["wordmark", t.wordmark],
        ["layout-word", t.layoutWord],
      ] as const
    ).map(([name, style]) =>
      [
        `@utility type-${name} {`,
        `  font-family: var(--font-${FAMILY_TOKEN[style.face]});`,
        `  font-size: ${rem(style.size)};`,
        `  line-height: ${rem(style.lineHeight)};`,
        `  font-weight: ${style.weight};`,
        "}",
      ].join("\n"),
    ),
  ];
  return lines.join("\n");
}

/** Compiles src/app.css with the token theme, keeping only the classes src/ uses. */
async function styles(): Promise<string> {
  // Tailwind's reset and utilities without its default theme, so the token theme is the only one.
  const input = [
    "@layer theme, base, components, utilities;",
    '@import "tailwindcss/preflight.css" layer(base);',
    '@import "tailwindcss/utilities.css" layer(utilities);',
    tailwindTheme(),
    readFileSync(join(SOURCE, "app.css"), "utf8"),
  ].join("\n");
  const compiler = await compile(input, { base: SOURCE, onDependency: () => {} });
  const scanner = new Scanner({
    sources: [
      { base: SOURCE, pattern: "**/*.{ts,tsx}", negated: false },
      { base: SOURCE, pattern: "**/*.test.{ts,tsx}", negated: true },
    ],
  });
  return optimize(compiler.build(scanner.scan()), { minify: true }).code;
}

/** Tailwind's package folder: its reset and utility rules are compiled into app.css, so its notice ships too. */
export const TAILWIND = join(PACKAGE, "node_modules", "tailwindcss");

/** The browser tab's icon: the Tallied mark from src/mark.ts, which the header draws too, in the mark colors. */
export function iconSvg(): string {
  const { mark } = dashboardTokens();
  const { square, stroke, tallies, strike, stop } = MARK;
  const line = ([x1, y1, x2, y2]: readonly number[]) => `x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"`;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${MARK.viewBox}">`,
    `<rect x="${square.x}" y="${square.y}" width="${square.size}" height="${square.size}" rx="${square.radius}" fill="${mark.square}"/>`,
    `<path d="${stroke.d}" fill="none" stroke="${mark.stroke}" stroke-width="${stroke.width}" stroke-linecap="round"/>`,
    `<g stroke="${mark.stroke}" stroke-width="${tallies.width}" stroke-linecap="round">${tallies.lines.map((l) => `<line ${line(l)}/>`).join("")}</g>`,
    `<line ${line(strike.line)} stroke="${mark.strike}" stroke-width="${strike.width}" stroke-linecap="round"/>`,
    `<circle cx="${stop.cx}" cy="${stop.cy}" r="${stop.r}" fill="${mark.strike}"/>`,
    "</svg>",
    "",
  ].join("\n");
}

/** The scripts index.html starts, which it asks for by the scripts' own version, as they ask for each other. */
const PAGE_SCRIPTS = ["shared.js", "app.js"] as const;

/**
 * index.html with each file it loads asked for with its build's version, so a file a browser kept from an earlier
 * release isn't reused for this one's address: the scripts by the version their imports carry (bundle.ts), so the
 * page's preload of shared.js is the same address app.js imports, and the rest (its style sheets and icon) by one of
 * their own. Every name must be in the page once, or the build fails.
 */
export function versionedPage(html: string, scriptVersion: string, pageFiles: ReadonlyMap<string, string>): string {
  const filesVersion = buildVersion([...pageFiles].map(([name, text]) => `${name}\n${text}`));
  const versions = [
    ...PAGE_SCRIPTS.map((name) => [name, scriptVersion] as const),
    ...[...pageFiles.keys()].map((name) => [name, filesVersion] as const),
  ];
  return versions.reduce((out, [name, version]) => {
    const attribute = new RegExp(`(href|src)="${name.replaceAll(".", "\\.")}"`, "g");
    const found = out.match(attribute)?.length ?? 0;
    if (found !== 1) throw new Error(`index.html should load ${name} once, not ${found} times.`);
    return out.replace(attribute, `$1="${name}?v=${version}"`);
  }, html);
}

export interface DashboardBuild {
  /** Each file by its name in dist/dashboard/, as text. */
  readonly files: ReadonlyMap<string, string>;
  /** The unminified scripts, joined, whose module comments name each package bundled into them. */
  readonly unminified: string;
  /** Each language's logo file in logos/, by its SHA-256, by language name (shippedLogos). */
  readonly logos: Readonly<Record<string, string>>;
}

export async function buildDashboard(): Promise<DashboardBuild> {
  const logos = shippedLogos();
  const [shipped, readable, css] = await Promise.all([
    bundle(true, pageConstants(logos.byLanguage)),
    bundle(false, pageConstants(logos.byLanguage)),
    styles(),
  ]);
  // What index.html loads besides its scripts: its style sheets and its icon.
  const pageFiles = new Map([
    ["app.css", css],
    ["theme.css", dashboardThemeCss()],
    ["fonts.css", fontsCss()],
    ["icon.svg", iconSvg()],
  ]);
  const files = new Map<string, string>([
    ["index.html", versionedPage(readFileSync(join(PACKAGE, "index.html"), "utf8"), shipped.version, pageFiles)],
    ...shipped.files,
    ...pageFiles,
    ["site-index.html", readFileSync(join(PACKAGE, "site-index.html"), "utf8")],
    ...shippedFonts(),
    ...logos.files,
  ]);
  return { files, unminified: [...readable.files.values()].join("\n"), logos: logos.byLanguage };
}
