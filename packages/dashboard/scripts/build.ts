// Builds the dashboard for the browser: the files the Action ships in dist/dashboard/ and each run publishes at
// /dashboard/. The Action's build (packages/action/scripts/build.ts) calls it, writes the files and their SHA-256s, and
// collects the notices of the npm packages bundled into app.js.
//
// - index.html: the page, as written in packages/dashboard/index.html.
// - app.js: src/main.tsx and what it imports, minified, for the browser, in production mode.
// - app.css: Tailwind, compiled from src/app.css with a theme made from the token file (tailwindTheme below), with
//   only the classes src/ uses, minified.
// - theme.css: Signal's colors as CSS variables, dark first, light under prefers-color-scheme: light.
// - fonts.css: Signal's three faces, the files render-cards keeps (unchanged, under the SIL Open Font License),
//   embedded as data: URLs, so the page loads nothing from anywhere but its own site.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { compile, optimize } from "@tailwindcss/node";
import { Scanner } from "@tailwindcss/oxide";
import {
  COLOR_ROLES,
  type ColorRole,
  colors,
  type FaceRole,
  faceFamilies,
  type Mode,
  RADIUS,
  SPACE,
  STYLES,
  TYPE_STYLES,
} from "@tallied/render-cards";

const ROOT = join(import.meta.dir, "..", "..", "..");
const PACKAGE = join(ROOT, "packages", "dashboard");
const SOURCE = join(PACKAGE, "src");
const FONTS = join(ROOT, "packages", "render-cards", "fonts");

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

interface ManifestFamily {
  readonly folder: string;
  readonly license: { readonly file: string };
  readonly files: readonly { readonly file: string; readonly axes?: { readonly wght?: readonly number[] } }[];
}

/** Each face Signal uses: its family, file, weight range and license, from render-cards' fonts/fonts.json. */
export function dashboardFonts(): { family: string; file: string; weights: string; license: string }[] {
  const manifest = JSON.parse(readFileSync(join(FONTS, "fonts.json"), "utf8")) as {
    readonly families: Readonly<Record<string, ManifestFamily>>;
  };
  const families = faceFamilies(PRESET);
  return [...new Set((["display", "text", "mono"] as const).map((role) => families[role]))].map((family) => {
    const entry = manifest.families[family];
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

function variables(mode: Mode, indent: string): string {
  const values = colors(PRESET, mode);
  return COLOR_ROLES.map((role) => `${indent}${variable(role)}: ${values[role]};`).join("\n");
}

export function dashboardThemeCss(): string {
  return (
    "/* Signal's colors, from tokens/tallied.tokens.json. Written by packages/dashboard/scripts/build.ts. */\n" +
    `:root {\n  color-scheme: dark;\n${variables("dark", "  ")}\n}\n\n` +
    `@media (prefers-color-scheme: light) {\n  :root {\n    color-scheme: light;\n${variables("light", "    ")}\n  }\n}\n`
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
const STACK: Record<FaceRole, string> = {
  display: "system-ui, sans-serif",
  text: "system-ui, sans-serif",
  mono: "ui-monospace, monospace",
};
const FONT_NAME: Record<FaceRole, string> = { display: "display", text: "sans", mono: "mono" };

/**
 * Tailwind's theme, made from the token file, with Tailwind's own scales cleared so a class can only use a token:
 * colors are the theme.css variables (so they follow light and dark), spacing is the space scale (p-5 is space.5,
 * 16px), rounded-* the radius scale, font-* the preset's three faces, and type-* each type style whole. Two
 * breakpoints: wide, where the page stops being a phone's, and roomy, where its parts sit side by side.
 */
export function tailwindTheme(): string {
  const families = faceFamilies(PRESET);
  const lines = [
    "@theme inline {",
    ...COLOR_ROLES.map((role) => `  --color${variable(role).slice(1)}: var(${variable(role)});`),
    "  --color-transparent: transparent;",
    "  --spacing-0: 0;",
    ...Object.entries(SPACE).map(([step, px]) => `  --spacing-${step}: ${rem(px)};`),
    ...Object.entries(RADIUS).map(([name, px]) => `  --radius-${name}: ${name === "full" ? "9999px" : rem(px)};`),
    ...(Object.keys(STACK) as FaceRole[]).map(
      (role) => `  --font-${FONT_NAME[role]}: "${families[role]}", ${STACK[role]};`,
    ),
    "  --breakpoint-wide: 54rem;",
    "  --breakpoint-roomy: 72rem;",
    "}",
    ...TYPE_STYLES.map((style) => {
      const s = STYLES[style];
      return [
        `@utility type-${style} {`,
        `  font-family: var(--font-${FONT_NAME[s.role]});`,
        `  font-size: ${rem(s.size)};`,
        `  line-height: ${rem(s.lineHeight)};`,
        `  font-weight: ${s.weight};`,
        `  letter-spacing: ${s.letterSpacing === 0 ? "normal" : `${s.letterSpacing / s.size}em`};`,
        "}",
      ].join("\n");
    }),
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
  const scanner = new Scanner({ sources: [{ base: SOURCE, pattern: "**/*.tsx", negated: false }] });
  return optimize(compiler.build(scanner.scan()), { minify: true }).code;
}

/** Bundles src/main.tsx for the browser; `minify` false keeps Bun's module comments, which name each package. */
async function bundle(minify: boolean): Promise<string> {
  const result = await Bun.build({
    entrypoints: [join(SOURCE, "main.tsx")],
    target: "browser",
    format: "esm",
    minify,
    define: { "process.env.NODE_ENV": '"production"' },
  });
  if (!result.success) {
    for (const log of result.logs) console.error(log);
    throw new Error("The dashboard didn't build.");
  }
  const js = result.outputs.find((output) => output.path.endsWith(".js"));
  if (js === undefined || result.outputs.length !== 1) throw new Error("The dashboard's build didn't make one app.js.");
  return js.text();
}

/** Tailwind's own license and version: its reset and utility rules are compiled into app.css. */
export function tailwindNotice(): string {
  const folder = join(PACKAGE, "node_modules", "tailwindcss");
  const { version } = JSON.parse(readFileSync(join(folder, "package.json"), "utf8")) as { version: string };
  const license = readFileSync(join(folder, "LICENSE"), "utf8").trim();
  return `tailwindcss ${version} (MIT), its reset and utility rules compiled into app.css\n\n${license}\n`;
}

export interface DashboardBuild {
  /** Each file by its name in dist/dashboard/, as text. */
  readonly files: ReadonlyMap<string, string>;
  /** The unminified bundle, whose module comments name each npm package bundled into app.js. */
  readonly unminified: string;
}

export async function buildDashboard(): Promise<DashboardBuild> {
  const [shipped, readable, css] = await Promise.all([bundle(true), bundle(false), styles()]);
  const files = new Map<string, string>([
    ["index.html", readFileSync(join(PACKAGE, "index.html"), "utf8")],
    ["app.js", shipped],
    ["app.css", css],
    ["theme.css", dashboardThemeCss()],
    ["fonts.css", fontsCss()],
  ]);
  return { files, unminified: readable };
}
