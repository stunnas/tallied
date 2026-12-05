// Writes src/cards/language-logos.ts, each language logo a card draws, and logos/LOGO-CREDITS.txt, the logos' notices,
// from the sources logos/language-logos.json pins: Simple Icons (CC0-1.0) for one-color shapes, devicon (MIT) for
// full-color originals, and dotnet/brand (CC0-1.0) for the .NET language icons. The Action's notices include
// LOGO-CREDITS.txt once its bundle holds the logos (see packages/action/scripts/build.ts).
//
// The manifest is kept by hand. It lists only the logos kept after a check of their owners' published guidelines,
// where any were found, and of any licence found for them (its $comment says what that check allows), or drawn despite
// a rule their owner sets, at the maintainer's choice (ownerRule, that rule, printed in the credits),
// with the Linguist
// language names each stands for, how it's colored, any trademark symbol its owner requires, any credit, and any licence
// texts that must travel with it. With `logo` marks, every other language, and Other, keeps the three-dot mark.
//
// The files are read from a folder laid out as `<source>/<path in that source's repo>` (e.g.
// `devicon/icons/python/python-original.svg`, `simple-icons/LICENSE.md`), with each other licence text as
// `notices/<its git blob ID>.txt`; the script never downloads anything itself. Every slug, path and blob ID is checked
// before a file is read, every file's git blob ID must match the manifest, and nothing is written until all have passed.
// A full-color logo keeps only plain shapes and gradients (FULL_COLOR_ELEMENTS and _ATTRIBUTES) with colors as hex, and
// its ids are prefixed so they can't meet the card's own; anything else stops the script. A full-color logo is drawn
// unchanged in both modes, whatever its contrast, since the language's name beside it says which language it is; a
// manifest `only` would keep it to one mode, the other drawing the three-dot mark, but no logo sets one now.
//
// Every full-color logo also gets a one-color shape (`shape`), for the cards that draw it in black or white or tint it
// (src/cards/shared/languages.tsx says when): the manifest's `oneColor` file, a Simple Icons shape or a devicon "plain"
// version, read and checked like the logo's own file; or, for a logo already in one color, its own art. Its colors,
// gradients and ids are dropped, so the card's class paints it. A full-color logo with neither stops the script. The
// manifest's oneColor and oneColorCredit become the generated module's `shape` and `shapeCredit`.
//
// To update: pick each source's release (or, for dotnet/brand, a commit) at least 14 days old, resolve its tag to a
// commit, fetch the files at that commit and note their blob IDs from `gh api repos/<repo>/git/trees/<commit>?recursive=1`,
// re-read each owner's guidelines and licence for any logo whose file changed or that's added, update the manifest
// (bumping `checked`), and run the script. Send it in one PR, reviewed as third-party data.
// Usage: bun packages/render-cards/scripts/language-logos.ts <folder>   (from the repo root)

import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import manifest from "../logos/language-logos.json" with { type: "json" };
import { parseXml, type XmlElement } from "../src/check/xml.ts";
import { gitBlobId } from "./font-manifest.ts";

const OUT = "packages/render-cards/src/cards/language-logos.ts";
const CREDITS = "packages/render-cards/logos/LOGO-CREDITS.txt";

const SHA = /^[0-9a-f]{40}$/;
/** A file's path inside its source: lowercase names, no `..`, ending in .svg. */
const FILE = /^(?:[a-z0-9][a-z0-9_-]*\/)*[a-z0-9][a-z0-9._-]*\.svg$/;
/** A source's licence or data file's path: no `..`, no leading slash. */
const SOURCE_FILE = /^(?:[A-Za-z0-9][A-Za-z0-9_-]*\/)*[A-Za-z0-9][A-Za-z0-9._-]*$/;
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
  /** The owner's rule this logo is drawn despite, at the maintainer's choice; listed in the credits. */
  readonly ownerRule?: string;
  /**
   * A full-color logo drawn in this mode only, at the maintainer's choice; the other mode draws the three-dot mark.
   * None sets it now.
   */
  readonly only?: string;
  /** The one-color version of a full-color logo, where its own art has more than one color. */
  readonly oneColor?: OneColorFile;
  /**
   * The credit a card carries in place of `credit` when it draws the one-color version: what's drawn, from where, and
   * that Tallied recolored it. Required with a credit on a full-color logo that may be recolored.
   */
  readonly oneColorCredit?: string;
  /**
   * Why a full-color logo may never be drawn recolored: where a licence, not only a trademark guideline, forbids it. A
   * card that would recolor it draws the three-dot mark instead.
   */
  readonly neverRecolor?: string;
}

/** A one-color version of a logo: a Simple Icons shape or a devicon "plain" file, pinned like the logo's own. */
export interface OneColorFile {
  readonly source: string;
  readonly file: string;
  readonly gitBlob: string;
}

/** A one-color shape: its grid's size and its elements, with no colors of their own. */
export interface Shape {
  readonly size: number;
  readonly nodes: readonly LogoNode[];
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
      /** The colors that decide whether it shows, each with the opacity it's drawn at. */
      readonly colors: readonly Paint[];
      /** Its one-color shape, for a card that draws it in black or white or tints it. */
      readonly shape: Shape;
    };

/**
 * Throws unless the logo's fields are ones the script knows and agree with each other: source, file, blob ID, color
 * rule, mark, only, licence files, oneColor, oneColorCredit and neverRecolor.
 */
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
  // Only an own-color logo carries its owner's symbol on the card, so a symbol anywhere else would never be drawn.
  if (logo.mark !== undefined && logo.color !== "own") throw new Error(`${logo.brand} has a mark but isn't own-color`);
  if (logo.only !== undefined && (logo.color !== "own" || (logo.only !== "light" && logo.only !== "dark"))) {
    throw new Error(`${logo.brand}'s only isn't light or dark on an own-color logo`);
  }
  for (const file of logo.licenseFiles ?? []) {
    if (!SHA.test(file.gitBlob)) throw new Error(`${logo.brand}'s licence file blob ID isn't a SHA`);
  }
  if (logo.neverRecolor !== undefined && (logo.color !== "own" || logo.oneColor !== undefined)) {
    throw new Error(
      `${logo.brand} has neverRecolor but isn't a full-color logo, or has a oneColor it would never draw`,
    );
  }
  const recolorable = logo.color === "own" && logo.neverRecolor === undefined;
  if ((recolorable && logo.credit !== undefined) !== (logo.oneColorCredit !== undefined)) {
    throw new Error(
      `${logo.brand}: a full-color logo with a credit that may be recolored has a oneColorCredit, and no other logo does`,
    );
  }
  const one = logo.oneColor;
  if (one !== undefined) {
    if (logo.color !== "own" || logo.hex !== undefined) {
      throw new Error(`${logo.brand} has a oneColor but isn't a full-color file`);
    }
    if (one.source !== "simple-icons" && one.source !== "devicon") {
      throw new Error(`${logo.brand}'s oneColor source isn't simple-icons or devicon`);
    }
    if (!Object.hasOwn(sources, one.source)) throw new Error(`${logo.brand}'s oneColor source isn't pinned`);
    if (!FILE.test(one.file) || one.file.split("/").includes("..")) throw new Error(`"${one.file}" isn't a logo path`);
    if (!SHA.test(one.gitBlob)) throw new Error(`${logo.brand}'s oneColor blob ID isn't a SHA`);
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

/** A color a logo paints with, and how opaque it is once its own and its parents' opacity are applied. */
export type Paint = readonly [color: string, alpha: number];

/**
 * A full-color logo's elements, keeping only what FULL_COLOR_ELEMENTS and FULL_COLOR_ATTRIBUTES allow, with every id
 * prefixed by `prefix`, every `url(#id)` pointing at one of the file's own ids, and every color hex; and the colors it
 * uses. Throws on anything else, so a file that needs more is looked at by hand.
 */
export function fullColor(
  name: string,
  text: string,
  prefix: string,
): { size: number; nodes: LogoNode[]; used: Paint[] } {
  let root: XmlElement;
  try {
    // The XML declaration, and xml:space (which only changes whitespace in text, which a logo may not hold), go first.
    root = parseXml(text.replace(/^<\?xml[^?]*\?>\s*/, "").replace(/^(<svg\b[^>]*?) xml:space="preserve"/, "$1"));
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
  const used: Paint[] = [];
  const paint = (value: string, attribute: string, alpha: number): string => {
    if (value === "none") return value;
    const ref = /^url\(#([A-Za-z0-9_-]+)\)$/.exec(value);
    if (ref !== null) {
      if (!ids.has(ref[1] ?? "")) throw new Error(`${name}'s ${attribute} points at an id it doesn't have`);
      return `url(#${prefix}${ref[1]})`;
    }
    const hex = NAMED[value] ?? value.toLowerCase();
    if (!HEX.test(hex)) throw new Error(`${name}'s ${attribute} "${value}" isn't hex, none or one of its gradients`);
    used.push([hex, alpha]);
    return hex;
  };
  const SHAPES = new Set(["path", "circle", "ellipse", "rect", "polygon"]);
  const SEE_THROUGH = ["opacity", "fill-opacity", "stop-opacity"];
  let inherits: number | undefined;
  // `filled`: an ancestor sets a fill. `alpha`: the opacity its ancestors leave it, by which its colors are weighed.
  const convert = (element: XmlElement, filled: boolean, parentAlpha: number): LogoNode => {
    if (!FULL_COLOR_ELEMENTS.has(element.name)) throw new Error(`${name} has a ${element.name}`);
    const alpha = element.attributes
      .filter((a) => SEE_THROUGH.includes(a.name))
      .reduce((product, a) => product * Math.min(1, Math.max(0, Number(a.value) || 0)), parentAlpha);
    const out: Record<string, string> = {};
    for (const a of element.attributes) {
      if (DROPPED.has(a.name)) continue;
      if (a.xlink || !FULL_COLOR_ATTRIBUTES.has(a.name)) throw new Error(`${name}'s ${element.name} has ${a.name}`);
      out[a.name] =
        a.name === "id"
          ? `${prefix}${a.value}`
          : a.name === "fill" || a.name === "stop-color"
            ? paint(a.value, a.name, alpha)
            : a.value;
    }
    // A stop with no color is black, SVG's default, written out as for fills.
    if (element.name === "stop" && out["stop-color"] === undefined)
      out["stop-color"] = paint("#000000", "stop-color", alpha);
    const hasFill = filled || out.fill !== undefined;
    if (SHAPES.has(element.name) && !hasFill) inherits = Math.max(inherits ?? 0, alpha);
    const children: LogoNode[] = [];
    for (const child of element.children) {
      if (child.kind === "text") {
        if (child.text.trim() !== "") throw new Error(`${name} has text`);
      } else {
        children.push(convert(child, hasFill || element.name.endsWith("Gradient"), alpha));
      }
    }
    return [element.name, out, children];
  };
  const nodes = root.children.flatMap((child) => {
    if (child.kind === "text") {
      if (child.text.trim() !== "") throw new Error(`${name} has text`);
      return [];
    }
    return [convert(child, false, 1)];
  });
  // A fill on the svg itself applies to everything inside, so it moves to a group around them; with none, SVG's
  // default, black, is written out, so the logo never takes a fill from the card around it. It counts as a color the
  // logo uses only when some opaque shape takes it.
  const counted = used.length;
  const rootFill = paint(attrs.get("fill") ?? "#000000", "fill", inherits ?? 1);
  if (inherits === undefined) used.splice(counted);
  return {
    size: Number(box[1]),
    nodes: [["g", { fill: rootFill }, nodes]],
    used: [...new Map(used.map((p) => [p.join("@"), p])).values()],
  };
}

/**
 * One logo's art from its file's bytes, checked against the manifest; for a full-color logo with a `oneColor` file,
 * that file's bytes too, for its shape.
 */
export function logoArt(logo: ManifestLogo, bytes: Uint8Array, oneColorBytes?: Uint8Array): Art {
  const name = `${logo.source}/${logo.file}`;
  checkBlob(name, bytes, logo.gitBlob);
  if (logo.source === "simple-icons") {
    const path = simpleIconPath(name, bytes);
    if (logo.hex === undefined) return { kind: "path", path };
    const hex = logo.hex.toLowerCase();
    const shape = { size: 24, nodes: [["path", { d: path }, []]] as const };
    return shown(logo, 24, [["path", { d: path, fill: hex }, []]], [[hex, 1]], shape);
  }
  const art = fullFile(name, bytes, prefixOf(logo));
  return shown(logo, art.size, art.nodes, art.used, shapeOf(logo, art, oneColorBytes));
}

function fullFile(name: string, bytes: Uint8Array, prefix: string) {
  if (bytes.byteLength > MAX_FULL_COLOR_BYTES) throw new Error(`${name} is over ${MAX_FULL_COLOR_BYTES} bytes`);
  return fullColor(name, utf8(name, bytes), prefix);
}

/** A full-color logo's one-color shape: its `oneColor` file's, or its own art's when that has one color. */
function shapeOf(
  logo: ManifestLogo,
  art: { size: number; nodes: readonly LogoNode[]; used: readonly Paint[] },
  oneColorBytes: Uint8Array | undefined,
): Shape {
  const one = logo.oneColor;
  if (one === undefined) {
    if (oneColorBytes !== undefined) throw new Error(`${logo.brand} has no oneColor to read`);
    if (!inOneColor(art.used)) {
      throw new Error(`${logo.brand} has more than one color, so it needs a oneColor file`);
    }
    return { size: art.size, nodes: oneColor(art.nodes) };
  }
  if (oneColorBytes === undefined) throw new Error(`${logo.brand}'s oneColor file wasn't read`);
  const name = `${one.source}/${one.file}`;
  checkBlob(name, oneColorBytes, one.gitBlob);
  if (one.source === "simple-icons")
    return { size: 24, nodes: [["path", { d: simpleIconPath(name, oneColorBytes) }, []]] };
  const plain = fullFile(name, oneColorBytes, DROPPED_ID_PREFIX);
  if (!inOneColor(plain.used)) throw new Error(`${name} has more than one color`);
  return { size: plain.size, nodes: oneColor(plain.nodes) };
}

/**
 * Whether a logo's art is one color at one opacity, so drawing every shape in one color changes nothing but the color:
 * `used` holds each color with its opacity once.
 */
const inOneColor = (used: readonly Paint[]) => used.length === 1;

/** The id prefix a one-color version's file is read with; its ids are dropped from the shape. */
const DROPPED_ID_PREFIX = "dropped-";

/** What a one-color shape drops: gradients, and the stops and definitions they live in. */
const NON_SHAPE = new Set(["defs", "linearGradient", "radialGradient", "stop"]);
/** The attributes a one-color shape drops: its colors, how see-through they are, and ids nothing points at now. */
const PAINT = new Set(["fill", "fill-opacity", "opacity", "id"]);

/** `nodes` with their colors, gradients and ids taken out, so the class around them paints every shape. */
export function oneColor(nodes: readonly LogoNode[]): LogoNode[] {
  return nodes.flatMap(([name, attributes, children]): LogoNode[] => {
    if (NON_SHAPE.has(name)) return [];
    const kept = Object.fromEntries(
      Object.entries(attributes).filter(([key, value]) => !PAINT.has(key) || (key === "fill" && value === "none")),
    );
    return [[name, kept, oneColor(children)]];
  });
}

/** A full-color logo's art, with the modes it's drawn in: both, unless its manifest's `only` keeps it to one. */
function shown(
  logo: ManifestLogo,
  size: number,
  nodes: readonly LogoNode[],
  used: readonly Paint[],
  shape: Shape,
): Art {
  const onLight = logo.only !== "dark";
  return { kind: "full", size, nodes, onLight, onDark: logo.only !== "light", colors: used, shape };
}

/** The prefix a full-color logo's ids take: its file's name, which no two logos share (logosModule refuses it). */
export const prefixOf = (logo: ManifestLogo) =>
  `logo-${(logo.file.split("/").pop() ?? "").replace(/\.svg$/, "").replace(/[^a-z0-9-]+/g, "-")}-`;

const idsOf = (nodes: readonly LogoNode[]): string[] =>
  nodes.flatMap(([, attributes, children]) => [
    ...(attributes.id === undefined ? [] : [attributes.id]),
    ...idsOf(children),
  ]);

/** Throws unless every source's name, licence path, data path and blob IDs are ones the script can safely read. */
export function checkSources(sources: Readonly<Record<string, Source>>): void {
  for (const [name, s] of Object.entries(sources)) {
    if (!/^[a-z]+(?:-[a-z]+)*$/.test(name)) throw new Error(`"${name}" isn't a source name`);
    if (!SHA.test(s.commit) || !SHA.test(s.licenseBlob))
      throw new Error(`${name}'s commit or licence blob isn't a SHA`);
    for (const path of [s.licensePath, ...(s.dataPath === undefined ? [] : [s.dataPath])]) {
      if (!SOURCE_FILE.test(path) || path.split("/").includes(".."))
        throw new Error(`"${path}" isn't a source file path`);
    }
    if (s.dataBlob !== undefined && !SHA.test(s.dataBlob)) throw new Error(`${name}'s data blob isn't a SHA`);
  }
}

/** An icon's file name in Simple Icons from its title, by Simple Icons' own rule (its sdk's titleToSlug). */
export function simpleIconsSlug(title: string): string {
  const replaced = title
    .toLowerCase()
    .replaceAll("+", "plus")
    .replaceAll(".", "dot")
    .replaceAll("&", "and")
    .replaceAll("đ", "d")
    .replaceAll("ħ", "h")
    .replaceAll("ı", "i")
    .replaceAll("ĸ", "k")
    .replaceAll("ŀ", "l")
    .replaceAll("ł", "l")
    .replaceAll("ß", "ss")
    .replaceAll("ŧ", "t")
    .replaceAll("ø", "o");
  return replaced.normalize("NFD").replace(/[^a-z0-9]/g, "");
}

/**
 * Throws unless each Simple Icons one-color version is an icon Simple Icons' data lists, and each listed under a licence
 * that asks for credit (any but CC0-1.0) has a oneColorCredit. Returns the listed licences by file, for the credits.
 */
export function checkOneColorListings(
  logos: readonly ManifestLogo[],
  icons: readonly { readonly title: string; readonly slug?: string; readonly license?: { readonly type?: string } }[],
): Map<string, string> {
  const iconFiles = new Map(icons.map((icon) => [`icons/${icon.slug ?? simpleIconsSlug(icon.title)}.svg`, icon]));
  const listedFiles = new Map(
    [...iconFiles].flatMap(([file, icon]) =>
      icon.license?.type === undefined ? [] : [[file, icon.license.type] as const],
    ),
  );
  for (const logo of logos) {
    if (logo.oneColor?.source !== "simple-icons") continue;
    if (!iconFiles.has(logo.oneColor.file)) {
      throw new Error(`${logo.brand}'s oneColor ${logo.oneColor.file} isn't an icon Simple Icons' data lists`);
    }
    const license = listedFiles.get(logo.oneColor.file);
    if (license !== undefined && license !== "CC0-1.0" && logo.oneColorCredit === undefined) {
      throw new Error(`${logo.brand}'s one-color version is listed under ${license}, so it needs a oneColorCredit`);
    }
  }
  return listedFiles;
}

/** Throws unless each own-color Simple Icons shape's hex is the one Simple Icons gives it. */
export function checkHexes(logos: readonly ManifestLogo[], hexes: ReadonlyMap<string, string>): void {
  for (const logo of logos) {
    if (logo.hex !== undefined && hexes.get(logo.brand) !== logo.hex.toLowerCase()) {
      throw new Error(`${logo.brand}'s hex isn't Simple Icons' ${hexes.get(logo.brand)}`);
    }
  }
}

/** The generated module's source, one entry per language, in name order. */
export function logosModule(
  sources: Readonly<Record<string, Source>>,
  logos: readonly ManifestLogo[],
  art: ReadonlyMap<string, Art>,
): string {
  const entries: [string, string][] = [];
  const seen = new Set<string>();
  const prefixes = new Set<string>();
  const ids = new Set<string>();
  for (const logo of logos) {
    const drawn = art.get(logo.brand);
    if (drawn === undefined) throw new Error(`no art for ${logo.brand}`);
    // Ids must be unique in a card: one logo's ids can't meet another's, nor its own drawn for a second language.
    const own = drawn.kind === "full" ? idsOf(drawn.nodes) : [];
    if (own.length > 0) {
      if (prefixes.has(prefixOf(logo))) throw new Error(`${logo.brand}'s ids share a prefix with another logo's`);
      prefixes.add(prefixOf(logo));
      // Prefixes can still nest (logo-r- and logo-r-original-), so the ids themselves must differ too.
      for (const id of own) {
        if (ids.has(id)) throw new Error(`${logo.brand}'s id ${id} is another logo's too`);
        ids.add(id);
      }
      if (logo.languages.length > 1) throw new Error(`${logo.brand} has ids, so it can stand for one language only`);
    }
    for (const language of logo.languages) {
      if (seen.has(language)) throw new Error(`${language} has two logos`);
      seen.add(language);
      const fields = [
        `brand: ${JSON.stringify(logo.brand)}`,
        `color: ${JSON.stringify(logo.color)}`,
        ...(logo.credit === undefined ? [] : [`credit: ${JSON.stringify(logo.credit)}`]),
        ...(logo.oneColorCredit === undefined ? [] : [`shapeCredit: ${JSON.stringify(logo.oneColorCredit)}`]),
        ...(logo.neverRecolor === undefined ? [] : ["neverRecolor: true"]),
        ...(logo.mark === undefined ? [] : [`mark: ${JSON.stringify(logo.mark)}`]),
        ...(drawn.kind === "path"
          ? [`path: ${JSON.stringify(drawn.path)}`]
          : [
              `size: ${drawn.size}`,
              `onLight: ${drawn.onLight}`,
              `onDark: ${drawn.onDark}`,
              `colors: ${JSON.stringify(drawn.colors)}`,
              `art: ${JSON.stringify(drawn.nodes)}`,
              `shape: ${JSON.stringify(drawn.shape)}`,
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
    "  /** The credit its licence asks for, carried in each card that draws it, unless `shapeCredit` replaces it. */",
    "  readonly credit?: string;",
    "}",
    "",
    "/** A one-color shape on a 24 by 24 grid: tinted in the language's color, or black or white only. */",
    "export interface ShapeLogo extends LogoBase {",
    '  readonly color: "chart" | "mono";',
    "  readonly path: string;",
    "}",
    "",
    "/**",
    " * A logo in its own colors, on a `size` by `size` grid: the original unchanged in appearance, a one-color logo's",
    " * shape, or, for one drawn despite its owner's rule, a one-color version.",
    " */",
    "export interface OwnColorLogo extends LogoBase {",
    '  readonly color: "own";',
    "  readonly size: number;",
    "  readonly art: readonly LogoNode[];",
    "  /**",
    "   * Whether it's drawn on light cards: always, unless the manifest's `only` keeps it to dark ones; where not,",
    "   * the three-dot mark is drawn.",
    "   */",
    "  readonly onLight: boolean;",
    "  /** The same on dark cards. */",
    "  readonly onDark: boolean;",
    "  /** The colors it's drawn in, each with the opacity it's drawn at. */",
    "  readonly colors: readonly (readonly [color: string, alpha: number])[];",
    "  /** The trademark symbol its owner requires, drawn after the language's name. */",
    '  readonly mark?: "™" | "®";',
    "  /** The credit a card carries in place of `credit` when it draws `shape` (the manifest's oneColorCredit). */",
    "  readonly shapeCredit?: string;",
    "  /** Set where a licence forbids recoloring it: a card that would recolor it draws the three-dot mark instead. */",
    "  readonly neverRecolor?: true;",
    "  /**",
    "   * Its one-color shape on its own `shape.size` grid, with no colors of its own: drawn in black or white, or tinted,",
    "   * where a card doesn't draw the logo in its own colors.",
    "   */",
    "  readonly shape: { readonly size: number; readonly nodes: readonly LogoNode[] };",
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
  texts: {
    readonly sources: ReadonlyMap<string, string>;
    readonly notices: ReadonlyMap<string, string>;
    /** The licence Simple Icons' data lists for an icon, by brand, where it lists one. */
    readonly listed: ReadonlyMap<string, string>;
    /** The same, by the icon's file in Simple Icons (`icons/<slug>.svg`), for one-color versions. */
    readonly listedFiles: ReadonlyMap<string, string>;
  },
): string {
  const rule = "-".repeat(80);
  const lines = logos.map((logo) =>
    [
      `${logo.brand} (${logo.languages.join(", ")}), from ${logo.source}`,
      `  Licence, as found: ${logo.license}`,
      ...(logo.source === "simple-icons" && texts.listed.has(logo.brand)
        ? [`  Simple Icons lists: ${texts.listed.get(logo.brand)}`]
        : []),
      ...(logo.credit === undefined ? [] : [`  Credit: ${logo.credit}`]),
      ...(logo.ownerRule === undefined ? [] : [`  Drawn despite the owner's rule: ${logo.ownerRule}`]),
      ...(logo.oneColor === undefined ? [] : [`  One-color version: ${logo.oneColor.source}/${logo.oneColor.file}`]),
      ...(logo.oneColor?.source === "simple-icons" && texts.listedFiles.has(logo.oneColor.file)
        ? [`  Simple Icons lists for it: ${texts.listedFiles.get(logo.oneColor.file)}`]
        : []),
      ...(logo.oneColorCredit === undefined ? [] : [`  Credit when drawn in one color: ${logo.oneColorCredit}`]),
      ...(logo.neverRecolor === undefined
        ? []
        : [`  Never recolored (the three-dot mark is drawn instead): ${logo.neverRecolor}`]),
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
    "language; Tallied isn't endorsed by any of them. Cards tint a logo in its language's color where its owner",
    "allows that, draw it in black or white where its owner allows only those, and otherwise draw it in its own colors",
    "(the original unchanged in appearance, a one-color logo's shape in that color, or, for one drawn despite its owner's",
    "rule, a one-color version), with any trademark symbol its owner requires",
    "after the language's name. A card that takes its preset's colors draws a logo kept in its own colors as a one-color",
    "version in black or white, against some owners' rules; where Tallied's user picks a language's color, or chooses to",
    "recolor every logo, a logo is tinted in its language's color, also against some owners' rules. A card drawing a",
    "one-color version carries the credit given for it below. A logo whose licence forbids recoloring it is drawn as the",
    "three-dot mark instead wherever a card would recolor it.",
    "Most were kept because the owner's published guidelines, where any were found, don't",
    `forbid this use, and any licence found for it allows it, as checked on ${checked}. Some are drawn despite a rule`,
    "their owner sets that these cards don't meet (a minimum size, permission not sought, a wordmark beside",
    "it), at the maintainer's choice; each says which below. The GPL logos (GNU Emacs, fish shell) are separate works,",
    "carried beside Tallied's code with their licence texts below, and each card that draws one carries its credit.",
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
  checkSources(sources);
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
  const icons = JSON.parse(utf8("data", read(join("simple-icons", data.dataPath), data.dataBlob))) as {
    title: string;
    slug?: string;
    hex: string;
    license?: { type?: string };
  }[];
  const listedFiles = checkOneColorListings(logos, icons);
  checkHexes(logos, new Map(icons.map((icon) => [icon.title, `#${icon.hex.toLowerCase()}`])));
  const listed = new Map(
    icons.flatMap((icon) => (icon.license?.type === undefined ? [] : [[icon.title, icon.license.type] as const])),
  );
  const art = new Map(
    logos.map((logo) => {
      const one = logo.oneColor;
      const oneBytes = one === undefined ? undefined : read(join(one.source, one.file), one.gitBlob);
      return [logo.brand, logoArt(logo, read(join(logo.source, logo.file), logo.gitBlob), oneBytes)];
    }),
  );
  const module = logosModule(sources, logos, art);
  const credits = creditsText(sources, manifest.checked, logos, {
    sources: sourceTexts,
    notices,
    listed,
    listedFiles,
  });
  writeFileSync(OUT, module);
  writeFileSync(CREDITS, credits);
  console.log(`Wrote ${OUT} and ${CREDITS}: ${logos.length} logos.`);
}
