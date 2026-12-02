// What a card may hold. Everything not listed here is refused, so adding to a list is a security change: each entry
// must be unable to run code, load anything from outside the card, or react to the viewer. Cards may animate, but only
// on load or on a timer.

const set = (...names: string[]): ReadonlySet<string> => new Set(names);

/** SVG elements, by local name. No `<a>`, `<image>`, `<feImage>`, `<foreignObject>`, `<script>` or `<iframe>`. */
export const ELEMENTS = set(
  "svg",
  "g",
  "defs",
  "title",
  "desc",
  "style",
  "symbol",
  "use",
  "rect",
  "circle",
  "ellipse",
  "line",
  "polyline",
  "polygon",
  "path",
  "text",
  "tspan",
  "linearGradient",
  "radialGradient",
  "stop",
  "clipPath",
  "mask",
  "pattern",
  "filter",
  "feBlend",
  "feColorMatrix",
  "feComposite",
  "feDropShadow",
  "feFlood",
  "feGaussianBlur",
  "feMerge",
  "feMergeNode",
  "feOffset",
  "animate",
  "animateTransform",
  "set",
);

/** Elements that may hold text other than whitespace. */
export const TEXT_ELEMENTS = set("text", "tspan", "title", "desc", "style");

export const ANIMATION_ELEMENTS = set("animate", "animateTransform", "set");

/** Elements whose `href` (or `xlink:href`) may point at an element in the same card. */
export const HREF_ELEMENTS = set(
  "use",
  "linearGradient",
  "radialGradient",
  "pattern",
  "animate",
  "animateTransform",
  "set",
);

/** Attributes holding numbers, lengths and percentages, separated by spaces or commas. */
export const NUMERIC_ATTRIBUTES = set(
  "x",
  "y",
  "x1",
  "y1",
  "x2",
  "y2",
  "cx",
  "cy",
  "r",
  "rx",
  "ry",
  "fx",
  "fy",
  "fr",
  "dx",
  "dy",
  "width",
  "height",
  "offset",
  "viewBox",
  "points",
  "pathLength",
  "textLength",
  "stdDeviation",
  "k1",
  "k2",
  "k3",
  "k4",
  "values",
);

/** Attributes holding one or more plain words (letters, digits and hyphens). */
export const KEYWORD_ATTRIBUTES = set(
  "gradientUnits",
  "spreadMethod",
  "patternUnits",
  "patternContentUnits",
  "clipPathUnits",
  "maskUnits",
  "maskContentUnits",
  "filterUnits",
  "primitiveUnits",
  "preserveAspectRatio",
  "lengthAdjust",
  "in",
  "in2",
  "result",
  "mode",
  "operator",
  "type",
  "role",
  "aria-hidden",
  "aria-labelledby",
);

/** Attributes whose value is shown or read as text and never parsed as a reference. */
export const TEXT_ATTRIBUTES = set("aria-label");

/** Attributes holding a transform list, checked as the CSS `transform` property. */
export const TRANSFORM_ATTRIBUTES = set("transform", "gradientTransform", "patternTransform");

/** What `attributeName` may name on `<animate>` and `<set>`. Never `href`, `style`, `class` or an event handler. */
export const ANIMATABLE = set(
  "opacity",
  "fill-opacity",
  "stroke-opacity",
  "stop-opacity",
  "stroke-width",
  "stroke-dasharray",
  "stroke-dashoffset",
  "fill",
  "stroke",
  "stop-color",
  "visibility",
  "display",
  "x",
  "y",
  "width",
  "height",
  "cx",
  "cy",
  "r",
  "rx",
  "ry",
  "x1",
  "y1",
  "x2",
  "y2",
  "dx",
  "dy",
  "offset",
  "d",
);

// CSS values

export type UrlRule = "none" | "fragment" | "font";

export interface ValueSpec {
  /** Function names, lowercased. `url()` is never listed: `urls` decides it. */
  readonly functions: ReadonlySet<string>;
  readonly urls: UrlRule;
  readonly strings: boolean;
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
  ["marker-start", REFERENCE],
  ["marker-mid", REFERENCE],
  ["marker-end", REFERENCE],
  ["font-family", spec([], "none", true)],
  ["transform", spec(TRANSFORM)],
  ["animation", spec(TIMING)],
  ["animation-timing-function", spec(TIMING)],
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

/** Pseudo-classes a selector may use: structural ones only, so no style reacts to the viewer. */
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

/** `@media` features and the values each may take. */
export const MEDIA_FEATURES: ReadonlyMap<string, ReadonlySet<string>> = new Map([
  ["prefers-reduced-motion", set("reduce", "no-preference")],
  ["prefers-color-scheme", set("light", "dark")],
]);

// Limits

/** A whole card, in bytes as UTF-8. */
export const MAX_CARD_BYTES = 1_048_576;
export const MAX_ELEMENTS = 4_000;
/** One embedded font's `data:` URL, in characters (about 300 KB of font). */
export const MAX_FONT_URL_CHARS = 400_000;
export const FONT_DATA_URL = /^data:font\/(?:woff2|woff|ttf|otf);base64,[A-Za-z0-9+/]+={0,2}$/;

export const ID = /^[A-Za-z_][A-Za-z0-9_-]*$/;
