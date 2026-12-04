// Writes src/cards/language-logos.ts, each language logo a card draws, and logos/LOGO-CREDITS.txt, the logos' notices,
// from the sources logos/language-logos.json pins: Simple Icons (CC0-1.0) for one-color shapes, devicon (MIT) for
// full-color originals, and dotnet/brand (CC0-1.0) for the .NET language icons. The Action's notices include
// LOGO-CREDITS.txt once its bundle holds the logos (see packages/action/scripts/build.ts).
//
// The manifest is kept by hand. It lists only the logos kept after a check of their owners' published guidelines,
// where any were found, and of any licence found for them (its $comment says what that check allows), with the Linguist
// language names each stands for, how it's colored, any trademark symbol its owner requires, any credit, and any licence
// texts that must travel with it. Every other language, and Other, keeps the three-dot mark.
//
// The files are read from a folder laid out as `<source>/<path in that source's repo>` (e.g.
// `devicon/icons/python/python-original.svg`, `simple-icons/LICENSE.md`), with each other licence text as
// `notices/<its git blob ID>.txt`; the script never downloads anything itself. Every slug, path and blob ID is checked
// before a file is read, every file's git blob ID must match the manifest, and nothing is written until all have passed.
// A full-color logo keeps only plain shapes and gradients (FULL_COLOR_ELEMENTS and _ATTRIBUTES) with colors as hex, and
// its ids are prefixed so they can't meet the card's own; anything else stops the script. A full-color logo is drawn
// in a mode only when one of its colors reaches 3:1 on every preset's card in that mode; otherwise that mode draws the
// three-dot mark.
//
// To update: pick each source's release (or, for dotnet/brand, a commit) at least 14 days old, resolve its tag to a
// commit, fetch the files at that commit and note their blob IDs from `gh api repos/<repo>/git/trees/<commit>?recursive=1`,
// re-read each owner's guidelines and licence for any logo whose file changed or that's added, update the manifest
// (bumping `checked`), and run the script. Send it in one PR, reviewed as third-party data.
// Usage: bun packages/render-cards/scripts/language-logos.ts <folder>   (from the repo root)

import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import manifest from "../logos/language-logos.json" with { type: "json" };
import { colors, type Mode, PRESETS } from "../src/card/theme.ts";
import { parseXml, type XmlElement } from "../src/check/xml.ts";
import { gitBlobId } from "./font-manifest.ts";

const OUT = "packages/render-cards/src/cards/language-logos.ts";
const CREDITS = "packages/render-cards/logos/LOGO-CREDITS.txt";

const SHA = /^[0-9a-f]{40}$/;
/** A file's path inside its source: lowercase names, no `..`, ending in .svg. */
const FILE = /^(?:[a-z0-9][a-z0-9_-]*\/)*[a-z0-9][a-z0-9._-]*\.svg$/;
/** A Simple Icons file: one path on the 24 by 24 grid, after its title. */
const ICON =
  /^<svg role="img" viewBox="0 0 24 24" xmlns="http:\/\/www\.w3\.org\/2000\/svg"><title>[^<]*<\/title><path d="([^"]+)"\/><\/svg>\s*$/;
/** Path data: commands and numbers only. */
const PATH = /^[MmLlHhVvCcSsQqTtAaZz0-9.,\s-]+$/;
const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
/** The color names a logo's file may use, as hex. */
const NAMED: Readonly<Record<string, string>> = { white: "#ffffff", black: "#000000" };
/** The most a full-color logo's file may weigh: a 12 px mark needs no more. */
export const MAX_FULL_COLOR_BYTES = 16_384;

/** What a full-color logo may hold. */
export const FULL_COLOR_ELEMENTS: ReadonlySet<string> = new Set([
  "g",
  "defs",
  "path",
  "circle",
  "ellipse",
  "rect",
  "polygon",
  "linearGradient",
  "radialGradient",
  "stop",
]);
/** The attributes a full-color logo's shapes and gradients may keep. */
export const FULL_COLOR_ATTRIBUTES: ReadonlySet<string> = new Set([
  "id",
  "d",
  "cx",
  "cy",
  "r",
  "rx",
  "ry",
  "fx",
  "fy",
  "x",
  "y",
  "x1",
  "y1",
  "x2",
  "y2",
  "width",
  "height",
  "points",
  "transform",
  "gradientTransform",
  "gradientUnits",
  "offset",
  "stop-color",
  "stop-opacity",
  "fill",
  "fill-rule",
  "clip-rule",
  "opacity",
  "fill-opacity",
]);
/** Rendering hints some files carry, dropped since they change nothing a card needs. */
const DROPPED = new Set(["shape-rendering"]);

export type SourceName = "simple-icons" | "devicon" | "dotnet-brand";

/** Where logos come from, as the manifest pins it. */
export interface Source {
  readonly repository: string;
  readonly release: string;
  readonly commit: string;
  readonly commitDate: string;
  readonly license: string;
  readonly licensePath: string;
  readonly licenseBlob: string;
  readonly dataPath?: string;
  readonly dataBlob?: string;
}

export interface LicenseFile {
  readonly repository: string;
  readonly commit: string;
  readonly path: string;
  readonly gitBlob: string;
}

export interface ManifestLogo {
  readonly brand: string;
  readonly source: string;
  readonly file: string;
  readonly gitBlob: string;
  readonly languages: readonly string[];
  readonly color: string;
  readonly license: string;
  readonly hex?: string;
  readonly mark?: string;
  readonly credit?: string;
  readonly licenseFiles?: readonly LicenseFile[];
}

/** One element of a full-color logo: its name, attributes and children. */
export type LogoNode = readonly [
  name: string,
  attributes: Readonly<Record<string, string>>,
  children: readonly LogoNode[],
];

/** What the script makes of one logo's file. */
export type Art =
  | { readonly kind: "path"; readonly path: string }
  | {
      readonly kind: "full";
      readonly size: number;
      readonly nodes: readonly LogoNode[];
      readonly onLight: boolean;
      readonly onDark: boolean;
    };

/** Throws unless the logo's source, file, blob ID, color rule and mark are ones the script knows. */
export function checkEntry(logo: ManifestLogo, sources: Readonly<Record<string, Source>>): void {
  if (!Object.hasOwn(sources, logo.source)) throw new Error(`${logo.brand}'s source "${logo.source}" isn't pinned`);
  if (!FILE.test(logo.file) || logo.file.split("/").includes("..")) throw new Error(`"${logo.file}" isn't a logo path`);
  if (!SHA.test(logo.gitBlob)) throw new Error(`${logo.brand}'s blob ID isn't a SHA`);
  if (logo.color !== "chart" && logo.color !== "mono" && logo.color !== "own") {
    throw new Error(`${logo.brand}'s color isn't chart, mono or own`);
  }
  if ((logo.color === "own") !== (logo.source !== "simple-icons" || logo.hex !== undefined)) {
    throw new Error(`${logo.brand}: an own-color logo is a full-color file, or a Simple Icons shape with its hex`);
  }
  if (logo.hex !== undefined && !HEX.test(logo.hex)) throw new Error(`${logo.brand}'s hex isn't a color`);
  if (logo.mark !== undefined && logo.mark !== "™" && logo.mark !== "®")
    throw new Error(`${logo.brand}'s mark isn't ™ or ®`);
  for (const file of logo.licenseFiles ?? []) {
    if (!SHA.test(file.gitBlob)) throw new Error(`${logo.brand}'s licence file blob ID isn't a SHA`);
  }
}

/** Throws unless `bytes` have the pinned git blob ID. */
export function checkBlob(name: string, bytes: Uint8Array, pinned: string): void {
  const blob = gitBlobId(bytes);
  if (blob !== pinned) throw new Error(`${name} has blob ${blob}, not the pinned ${pinned}`);
}

function utf8(name: string, bytes: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new Error(`${name} isn't UTF-8`);
  }
}

/** The path in a Simple Icons file; throws when the file isn't a single path on the 24 grid. */
export function simpleIconPath(name: string, bytes: Uint8Array): string {
  const path = ICON.exec(utf8(name, bytes))?.[1];
  if (path === undefined || !PATH.test(path)) throw new Error(`${name} isn't a single path on the 24 grid`);
  return path;
}

/** WCAG's contrast ratio between two #rrggbb or #rgb colors. */
export function contrast(a: string, b: string): number {
  const luminance = (hex: string) => {
    const full = hex.length === 4 ? `#${[...hex.slice(1)].map((c) => c + c).join("")}` : hex;
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const c = Number.parseInt(full.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (bl ?? 0);
  };
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
}

/** Whether any of the colors reaches 3:1 on every preset's card in the mode. */
export function showsOn(mode: Mode, used: readonly string[]): boolean {
  const cards = PRESETS.map((preset) => colors(preset, mode)["surface.card"]);
  return used.some((color) => cards.every((card) => contrast(color, card) >= 3));
}

/**
 * A full-color logo's elements, keeping only what FULL_COLOR_ELEMENTS and FULL_COLOR_ATTRIBUTES allow, with every id
 * prefixed by `prefix`, every `url(#id)` pointing at one of the file's own ids, and every color hex; and the colors it
 * uses. Throws on anything else, so a file that needs more is looked at by hand.
 */
export function fullColor(
  name: string,
  text: string,
  prefix: string,
): { size: number; nodes: LogoNode[]; used: string[] } {
  let root: XmlElement;
  try {
    root = parseXml(text.replace(/^<\?xml[^?]*\?>\s*/, ""));
  } catch (error) {
    throw new Error(`${name} isn't plain SVG: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (root.name !== "svg") throw new Error(`${name} isn't an svg`);
  const attrs = new Map(root.attributes.map((a) => [a.name, a.value]));
  const box = /^0 0 ([0-9]+(?:\.[0-9]+)?) ([0-9]+(?:\.[0-9]+)?)$/.exec(attrs.get("viewBox") ?? "");
  if (box === null || box[1] !== box[2]) throw new Error(`${name} has no square viewBox from 0 0`);
  for (const key of attrs.keys()) {
    if (!["viewBox", "xmlns", "width", "height", "fill", "version"].includes(key)) {
      throw new Error(`${name}'s svg has ${key}`);
    }
  }
  const ids = new Set<string>();
  const collect = (element: XmlElement) => {
    for (const a of element.attributes) if (a.name === "id") ids.add(a.value);
    for (const child of element.children) if (child.kind === "element") collect(child);
  };
  collect(root);
  const used: string[] = [];
  const paint = (value: string, attribute: string): string => {
    if (value === "none") return value;
    const ref = /^url\(#([A-Za-z0-9_-]+)\)$/.exec(value);
    if (ref !== null) {
      if (!ids.has(ref[1] ?? "")) throw new Error(`${name}'s ${attribute} points at an id it doesn't have`);
      return `url(#${prefix}${ref[1]})`;
    }
    const hex = NAMED[value] ?? value.toLowerCase();
    if (!HEX.test(hex)) throw new Error(`${name}'s ${attribute} "${value}" isn't hex, none or one of its gradients`);
    used.push(hex);
    return hex;
  };
  const SHAPES = new Set(["path", "circle", "ellipse", "rect", "polygon"]);
  let inherits = false;
  const convert = (element: XmlElement, filled: boolean): LogoNode => {
    if (!FULL_COLOR_ELEMENTS.has(element.name)) throw new Error(`${name} has a ${element.name}`);
    const out: Record<string, string> = {};
    for (const a of element.attributes) {
      if (DROPPED.has(a.name)) continue;
      if (a.xlink || !FULL_COLOR_ATTRIBUTES.has(a.name)) throw new Error(`${name}'s ${element.name} has ${a.name}`);
      out[a.name] =
        a.name === "id"
          ? `${prefix}${a.value}`
          : a.name === "fill" || a.name === "stop-color"
            ? paint(a.value, a.name)
            : a.value;
    }
    if (element.name === "stop" && out["stop-color"] === undefined) throw new Error(`${name} has a stop with no color`);
    const hasFill = filled || out.fill !== undefined;
    if (SHAPES.has(element.name) && !hasFill) inherits = true;
    const children: LogoNode[] = [];
    for (const child of element.children) {
      if (child.kind === "text") {
        if (child.text.trim() !== "") throw new Error(`${name} has text`);
      } else {
        children.push(convert(child, hasFill || element.name.endsWith("Gradient")));
      }
    }
    return [element.name, out, children];
  };
  const nodes = root.children.flatMap((child) => {
    if (child.kind === "text") {
      if (child.text.trim() !== "") throw new Error(`${name} has text`);
      return [];
    }
    return [convert(child, false)];
  });
  // A fill on the svg itself applies to everything inside, so it moves to a group around them; with none, SVG's
  // default, black, is written out, so the logo never takes a fill from the card around it.
  const counted = used.length;
  const rootFill = paint(attrs.get("fill") ?? "#000000", "fill");
  // The svg's fill counts as a color the logo uses only when some shape takes it.
  if (!inherits) used.splice(counted);
  return { size: Number(box[1]), nodes: [["g", { fill: rootFill }, nodes]], used: [...new Set(used)] };
}

/** One logo's art from its file's bytes, checked against the manifest. */
export function logoArt(logo: ManifestLogo, bytes: Uint8Array, slug: string): Art {
  const name = `${logo.source}/${logo.file}`;
  checkBlob(name, bytes, logo.gitBlob);
  if (logo.source === "simple-icons") {
    const path = simpleIconPath(name, bytes);
    if (logo.hex === undefined) return { kind: "path", path };
    return shown(logo, 24, [["path", { d: path, fill: logo.hex.toLowerCase() }, []]], [logo.hex.toLowerCase()]);
  }
  if (bytes.byteLength > MAX_FULL_COLOR_BYTES) throw new Error(`${name} is over ${MAX_FULL_COLOR_BYTES} bytes`);
  const art = fullColor(name, utf8(name, bytes), `logo-${slug}-`);
  return shown(logo, art.size, art.nodes, art.used);
}

/** A full-color logo's art, with the modes it shows in; throws when it shows in neither. */
function shown(logo: ManifestLogo, size: number, nodes: readonly LogoNode[], used: readonly string[]): Art {
  const onLight = showsOn("light", used);
  const onDark = showsOn("dark", used);
  if (!onLight && !onDark) throw new Error(`${logo.brand} has no color that shows on light or dark cards`);
  return { kind: "full", size, nodes, onLight, onDark };
}

/** A logo's slug for ids: its brand in lowercase letters and digits. */
export const slugOf = (brand: string) => brand.toLowerCase().replace(/[^a-z0-9]+/g, "");

/** The generated module's source, one entry per language, in name order. */
export function logosModule(
  sources: Readonly<Record<string, Source>>,
  logos: readonly ManifestLogo[],
  art: ReadonlyMap<string, Art>,
): string {
  const entries: [string, string][] = [];
  const seen = new Set<string>();
  for (const logo of logos) {
    const drawn = art.get(logo.brand);
    if (drawn === undefined) throw new Error(`no art for ${logo.brand}`);
    for (const language of logo.languages) {
      if (seen.has(language)) throw new Error(`${language} has two logos`);
      seen.add(language);
      const fields = [
        `brand: ${JSON.stringify(logo.brand)}`,
        `color: ${JSON.stringify(logo.color)}`,
        ...(logo.credit === undefined ? [] : [`credit: ${JSON.stringify(logo.credit)}`]),
        ...(logo.mark === undefined ? [] : [`mark: ${JSON.stringify(logo.mark)}`]),
        ...(drawn.kind === "path"
          ? [`path: ${JSON.stringify(drawn.path)}`]
          : [
              `size: ${drawn.size}`,
              `onLight: ${drawn.onLight}`,
              `onDark: ${drawn.onDark}`,
              `art: ${JSON.stringify(drawn.nodes)}`,
            ]),
      ];
      entries.push([language, `  ${JSON.stringify(language)}: { ${fields.join(", ")} },`]);
    }
  }
  entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const pins = Object.entries(sources).map(([name, s]) => `//   ${name} ${s.release} (${s.commit})`);
  return `${[
    "// Generated by scripts/language-logos.ts from logos/language-logos.json and, pinned there:",
    ...pins,
    "// Don't edit by hand: change the manifest and run the script. Each logo stays its owner's trademark, used only to",
    "// name the language; logos/LOGO-CREDITS.txt has the credits and licences.",
    "",
    "/** One element of a full-color logo: its name, attributes and children, as the script checked them. */",
    "export type LogoNode = readonly [name: string, attributes: Readonly<Record<string, string>>, children: readonly LogoNode[]];",
    "",
    "interface LogoBase {",
    "  /** The logo's owner's name for it. */",
    "  readonly brand: string;",
    "  /** The credit its licence asks for, carried in each card that draws it. */",
    "  readonly credit?: string;",
    "}",
    "",
    "/** A one-color shape on a 24 by 24 grid: tinted in the language's chart color, or black or white only. */",
    "export interface ShapeLogo extends LogoBase {",
    '  readonly color: "chart" | "mono";',
    "  readonly path: string;",
    "}",
    "",
    "/** A logo drawn unchanged in its own colors, on a `size` by `size` grid. */",
    "export interface OwnColorLogo extends LogoBase {",
    '  readonly color: "own";',
    "  readonly size: number;",
    "  readonly art: readonly LogoNode[];",
    "  /** Whether one of its colors reaches 3:1 on every preset's light card; where not, the three-dot mark is drawn. */",
    "  readonly onLight: boolean;",
    "  /** The same on dark cards. */",
    "  readonly onDark: boolean;",
    "  /** The trademark symbol its owner requires beside it. */",
    '  readonly mark?: "™" | "®";',
    "}",
    "",
    "export type LanguageLogo = ShapeLogo | OwnColorLogo;",
    "",
    "/** The logo for each Linguist language name that has one. */",
    "export const LANGUAGE_LOGOS: Readonly<Record<string, LanguageLogo>> = {",
    ...entries.map(([, line]) => line),
    "};",
  ].join("\n")}\n`;
}

/**
 * The notices for the logos: each source's licence, that each logo stays its owner's trademark, each logo's brand,
 * languages, source, licence as found (often none) and credit, and the licence texts its licence asks to travel with it.
 */
export function creditsText(
  sources: Readonly<Record<string, Source>>,
  checked: string,
  logos: readonly ManifestLogo[],
  texts: { readonly sources: ReadonlyMap<string, string>; readonly notices: ReadonlyMap<string, string> },
): string {
  const rule = "-".repeat(80);
  const lines = logos.map((logo) =>
    [
      `${logo.brand} (${logo.languages.join(", ")}), from ${logo.source}`,
      `  Licence, as found: ${logo.license}`,
      ...(logo.credit === undefined ? [] : [`  Credit: ${logo.credit}`]),
      ...(logo.licenseFiles ?? []).map((f) => `  Licence text below: ${f.repository}/blob/${f.commit}/${f.path}`),
    ].join("\n"),
  );
  const sourceTexts = Object.entries(sources).map(
    ([name, s]) =>
      `${name} ${s.release} (${s.repository}, commit ${s.commit}), ${s.license}:\n\n${(texts.sources.get(name) ?? "").trim()}`,
  );
  const noticeTexts = logos.flatMap((logo) =>
    (logo.licenseFiles ?? []).map(
      (f) =>
        `${logo.brand} logo: ${f.repository}/blob/${f.commit}/${f.path}\n\n${(texts.notices.get(f.gitBlob) ?? "").trim()}`,
    ),
  );
  return `${[
    "Language logos, from the sources below. Each logo stays its owner's trademark and is used only to name the",
    "language; Tallied isn't endorsed by any of them. Cards tint a logo in its language's chart color where its owner",
    "allows that, draw it in black or white where its owner allows only those, and otherwise draw it unchanged in its own",
    "colors, with any trademark symbol its owner requires. Each was kept because its owner's published guidelines, where",
    `any were found, don't forbid this use, and any licence found for it allows it, as checked on ${checked}.`,
    "",
    ...lines,
    "",
    rule,
    "",
    [...sourceTexts, ...noticeTexts].join(`\n\n${rule}\n\n`),
  ].join("\n")}\n`;
}

if (import.meta.main) {
  const folder = process.argv[2];
  if (folder === undefined) throw new Error("usage: bun packages/render-cards/scripts/language-logos.ts <folder>");
  const sources = manifest.sources as Readonly<Record<SourceName, Source>>;
  const logos = manifest.logos as readonly ManifestLogo[];
  for (const logo of logos) checkEntry(logo, sources);
  for (const [name, s] of Object.entries(sources)) {
    if (!SHA.test(s.commit) || !SHA.test(s.licenseBlob))
      throw new Error(`${name}'s commit or licence blob isn't a SHA`);
  }
  const read = (path: string, blob: string) => {
    const bytes = new Uint8Array(readFileSync(join(folder, path)));
    checkBlob(path, bytes, blob);
    return bytes;
  };
  const sourceTexts = new Map(
    Object.entries(sources).map(([name, s]) => [name, utf8(name, read(join(name, s.licensePath), s.licenseBlob))]),
  );
  const notices = new Map(
    logos.flatMap((logo) =>
      (logo.licenseFiles ?? []).map((f) => [
        f.gitBlob,
        utf8(f.path, read(join("notices", `${f.gitBlob}.txt`), f.gitBlob)),
      ]),
    ),
  );
  // An own-color Simple Icons shape keeps the hex Simple Icons gives it.
  const data = sources["simple-icons"];
  if (data.dataPath === undefined || data.dataBlob === undefined)
    throw new Error("simple-icons has no data file pinned");
  const hexes = new Map(
    (
      JSON.parse(utf8("data", read(join("simple-icons", data.dataPath), data.dataBlob))) as {
        title: string;
        hex: string;
      }[]
    ).map((icon) => [icon.title, `#${icon.hex.toLowerCase()}`]),
  );
  for (const logo of logos) {
    if (logo.hex !== undefined && hexes.get(logo.brand) !== logo.hex.toLowerCase()) {
      throw new Error(`${logo.brand}'s hex isn't Simple Icons' ${hexes.get(logo.brand)}`);
    }
  }
  const art = new Map(
    logos.map((logo) => [
      logo.brand,
      logoArt(logo, read(join(logo.source, logo.file), logo.gitBlob), slugOf(logo.brand)),
    ]),
  );
  const module = logosModule(sources, logos, art);
  const credits = creditsText(sources, manifest.checked, logos, { sources: sourceTexts, notices });
  writeFileSync(OUT, module);
  writeFileSync(CREDITS, credits);
  console.log(`Wrote ${OUT} and ${CREDITS}: ${logos.length} logos.`);
}
