// Builds the dashboard for the browser: the files the Action ships in dist/dashboard/ and each run publishes at
// /dashboard/. The Action's build (packages/action/scripts/build.ts) calls it, writes the files and their SHA-256s, and
// collects the notices of the npm packages bundled into app.js.
//
// - index.html: the page, as written in packages/dashboard/index.html.
// - app.js and app.css: src/main.tsx and what it imports, minified, for the browser, in production mode.
// - theme.css: Signal's colors from tokens/tallied.tokens.json as CSS variables, dark first, light under
//   prefers-color-scheme: light.
// - fonts.css: Signal's three faces, the files render-cards keeps (unchanged, under the SIL Open Font License),
//   embedded as data: URLs, so the page loads nothing from anywhere but its own site.

import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..", "..", "..");
const PACKAGE = join(ROOT, "packages", "dashboard");
const FONTS = join(ROOT, "packages", "render-cards", "fonts");

/** The faces the dashboard uses, each a file render-cards keeps, with its license. */
export const DASHBOARD_FONTS = [
  {
    family: "Bricolage Grotesque",
    file: "bricolagegrotesque/BricolageGrotesque[opsz,wdth,wght].ttf",
    weights: "200 800",
  },
  { family: "Geist", file: "geist/Geist[wght].ttf", weights: "100 900" },
  { family: "Geist Mono", file: "geistmono/GeistMono[wght].ttf", weights: "100 900" },
] as const;

/** The license of a font file, beside it. */
export const fontLicense = (file: string) => join(FONTS, file.split("/")[0] ?? "", "OFL.txt");

interface Hex {
  readonly $value: { readonly hex: string };
}
type Colors = Record<string, Hex | Record<string, Hex>>;

/** CSS variables for one mode of the Signal preset: the roles the dashboard paints with. */
function variables(colors: Colors): string {
  const pick = (group: string, name?: string) => {
    const node = colors[group] as Hex | Record<string, Hex> | undefined;
    const hex =
      name === undefined ? (node as Hex | undefined)?.$value.hex : (node as Record<string, Hex>)?.[name]?.$value.hex;
    if (hex === undefined)
      throw new Error(`The token file has no ${group}${name === undefined ? "" : `.${name}`} color.`);
    return hex;
  };
  const roles: [string, string][] = [
    ["page", pick("surface", "page")],
    ["card", pick("surface", "card")],
    ["border", pick("border", "subtle")],
    ["text", pick("text", "default")],
    ["muted", pick("text", "muted")],
    ["accent", pick("accent")],
    ["play", pick("play")],
    ...["1", "2", "3", "4", "5"].map((n): [string, string] => [`chart-${n}`, pick("chart", n)]),
  ];
  return roles.map(([name, hex]) => `  --${name}: ${hex};`).join("\n");
}

export function themeCss(): string {
  const tokens = JSON.parse(readFileSync(join(ROOT, "tokens", "tallied.tokens.json"), "utf8"));
  const signal = tokens.theme.signal;
  return (
    "/* Signal's colors, from tokens/tallied.tokens.json. Written by packages/dashboard/scripts/build.ts. */\n" +
    `:root {\n  color-scheme: dark;\n${variables(signal.dark.color)}\n}\n\n` +
    `@media (prefers-color-scheme: light) {\n  :root {\n    color-scheme: light;\n${variables(signal.light.color).replaceAll("\n  ", "\n    ").replace(/^ {2}/, "    ")}\n  }\n}\n`
  );
}

export function fontsCss(): string {
  const faces = DASHBOARD_FONTS.map(({ family, file, weights }) => {
    const data = readFileSync(join(FONTS, file)).toString("base64");
    return `@font-face {\n  font-family: "${family}";\n  font-weight: ${weights};\n  font-display: swap;\n  src: url("data:font/ttf;base64,${data}") format("truetype");\n}`;
  });
  return `/* Signal's faces, unchanged, under the SIL Open Font License 1.1 (THIRD-PARTY-LICENSES.txt). */\n${faces.join("\n\n")}\n`;
}

/** Bundles src/main.tsx for the browser; `minify` false keeps Bun's module comments, which name each package. */
async function bundle(minify: boolean): Promise<{ readonly js: string; readonly css: string }> {
  const result = await Bun.build({
    entrypoints: [join(PACKAGE, "src", "main.tsx")],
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
  const css = result.outputs.find((output) => output.path.endsWith(".css"));
  if (js === undefined || css === undefined) throw new Error("The dashboard's build made no app.js or app.css.");
  return { js: await js.text(), css: await css.text() };
}

export interface DashboardBuild {
  /** Each file by its name in dist/dashboard/, as text. */
  readonly files: ReadonlyMap<string, string>;
  /** The unminified bundle, whose module comments name each npm package bundled into app.js. */
  readonly unminified: string;
}

export async function buildDashboard(): Promise<DashboardBuild> {
  const [shipped, readable] = await Promise.all([bundle(true), bundle(false)]);
  const files = new Map<string, string>([
    ["index.html", readFileSync(join(PACKAGE, "index.html"), "utf8")],
    ["app.js", shipped.js],
    ["app.css", shipped.css],
    ["theme.css", themeCss()],
    ["fonts.css", fontsCss()],
  ]);
  return { files, unminified: readable.js };
}
