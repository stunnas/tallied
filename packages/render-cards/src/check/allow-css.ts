// What CSS a card may hold: properties and the values each takes, units, selector parts, at-rules and media
// features. With allow.ts, these are every list of names the card check accepts; the grammar of selectors and values
// is in css-check.ts.

const set = (...names: string[]): ReadonlySet<string> => new Set(names);

export type UrlRule = "none" | "fragment" | "font";

export interface ValueSpec {
  /** Function names, lowercased. `url()` is never listed: `urls` decides it. */
  readonly functions: ReadonlySet<string>;
  readonly urls: UrlRule;
  readonly strings: boolean;
  /** When set, the value is exactly one of these keywords and nothing else. */
  readonly keywords?: ReadonlySet<string>;
}

const COLOR = ["rgb", "rgba", "hsl", "hsla"];
const TRANSFORM = [
  "matrix",
  "translate",
  "translatex",
  "translatey",
  "scale",
  "scalex",
  "scaley",
  "rotate",
  "skew",
  "skewx",
  "skewy",
];
const TIMING = ["cubic-bezier", "steps"];
const FILTER = ["blur", "brightness", "contrast", "drop-shadow", "grayscale", "opacity", "saturate", ...COLOR];

const spec = (functions: string[], urls: UrlRule = "none", strings = false): ValueSpec => ({
  functions: new Set(functions),
  urls,
  strings,
});

const PLAIN = spec([]);
const PAINT = spec(COLOR, "fragment");
const COLOR_VALUE = spec(COLOR);
const REFERENCE = spec([], "fragment");

const plain = (...names: string[]) => names.map((n) => [n, PLAIN] as const);
const oneOf = (...keywords: string[]): ValueSpec => ({ ...PLAIN, keywords: new Set(keywords) });

/**
 * Text direction, for right-to-left and mixed text: never the override values (`bidi-override`, `isolate-override`),
 * which would reverse what a name says. Only Tallied's own layouts may set them; a user's CSS may not, so it can't undo
 * the build's bidi paragraphs and isolation (Line and Isolate in card/components.tsx; checkUserCss).
 */
export const BIDI_PROPERTIES = set("direction", "unicode-bidi");

/** Properties allowed in style rules, `style` attributes and keyframes. No custom properties, no `transition`. */
export const PROPERTIES: ReadonlyMap<string, ValueSpec> = new Map([
  ["fill", PAINT],
  ["stroke", PAINT],
  ["color", COLOR_VALUE],
  ["stop-color", COLOR_VALUE],
  ["flood-color", COLOR_VALUE],
  ["lighting-color", COLOR_VALUE],
  ["filter", spec(FILTER, "fragment")],
  ["mask", REFERENCE],
  ["clip-path", REFERENCE],
  ["font-family", spec([], "none", true)],
  ["transform", spec(TRANSFORM)],
  ["animation", spec(TIMING)],
  ["animation-timing-function", spec(TIMING)],
  ["direction", oneOf("ltr", "rtl")],
  ["unicode-bidi", oneOf("isolate", "plaintext")],
  ...plain(
    "opacity",
    "fill-opacity",
    "stroke-opacity",
    "stop-opacity",
    "flood-opacity",
    "stroke-width",
    "stroke-dasharray",
    "stroke-dashoffset",
    "stroke-miterlimit",
    "stroke-linecap",
    "stroke-linejoin",
    "fill-rule",
    "clip-rule",
    "font-size",
    "font-weight",
    "font-style",
    "font-variant-numeric",
    "letter-spacing",
    "word-spacing",
    "text-anchor",
    "dominant-baseline",
    "alignment-baseline",
    "baseline-shift",
    "text-decoration",
    "visibility",
    "display",
    "overflow",
    "paint-order",
    "vector-effect",
    "shape-rendering",
    "text-rendering",
    "color-interpolation-filters",
    "mix-blend-mode",
    "isolation",
    "transform-origin",
    "transform-box",
    "animation-name",
    "animation-duration",
    "animation-delay",
    "animation-iteration-count",
    "animation-direction",
    "animation-fill-mode",
  ),
]);

/** Properties allowed in `@font-face`. `src` may only name a font the build embedded (see the check's options). */
export const FONT_FACE_PROPERTIES: ReadonlyMap<string, ValueSpec> = new Map([
  ["font-family", spec([], "none", true)],
  ["src", spec(["format"], "font", true)],
  ...plain("font-weight", "font-style", "font-display"),
]);

/** Properties that are also SVG presentation attributes: the attribute is checked as the property. */
export const PRESENTATION_ATTRIBUTES: ReadonlyMap<string, ValueSpec> = new Map(
  [...PROPERTIES].filter(([name]) => !name.startsWith("animation") && name !== "transform"),
);

/** Units a dimension may have, lowercased. */
export const UNITS = set("px", "em", "rem", "ex", "ch", "pt", "deg", "rad", "grad", "turn", "s", "ms", "fr");

/** Pseudo-classes a selector may use: structural ones only, so no style reacts to what the viewer does. */
export const PSEUDO_CLASSES = set(
  "root",
  "first-child",
  "last-child",
  "only-child",
  "first-of-type",
  "last-of-type",
  "only-of-type",
);
export const PSEUDO_CLASS_FUNCTIONS = set("nth-child", "nth-last-child", "nth-of-type", "nth-last-of-type");

/** Combinators and the universal selector: none depends on the viewer. */
export const SELECTOR_DELIMS = set("*", ">", "+", "~");

/**
 * At-rules: `@font-face` (top level, with an embedded font as its only source), `@keyframes` (top level, one name)
 * and `@media` (top level, holding style rules only, with conditions from MEDIA_FEATURES).
 */
export const AT_RULES = set("font-face", "keyframes", "media");

/**
 * `@media` features and the values each may take: viewer settings, never interaction. Each condition is written in
 * full, `(feature: value)`, and conditions join with `and`; bare features and comma lists are refused.
 */
export const MEDIA_FEATURES: ReadonlyMap<string, ReadonlySet<string>> = new Map([
  ["prefers-reduced-motion", set("reduce", "no-preference")],
  ["prefers-color-scheme", set("light", "dark")],
  ["prefers-contrast", set("more", "less", "no-preference")],
  ["forced-colors", set("active", "none")],
]);
