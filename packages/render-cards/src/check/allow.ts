// What a card may hold. This file and allow-css.ts hold every list of names the card check accepts (elements,
// attributes, CSS properties, functions, units, selector parts, at-rules and media features) and every size limit;
// anything not on a list is refused. The grammar of each value form is written where it's read: numbers in css.ts;
// path data, class names and timing in check-card.ts; selectors, keyframe selectors and CSS value tokens in
// css-check.ts; and namespaces and the rest of XML's syntax in xml.ts. Ids, language tags and font `data:` URLs
// are defined here, since more than one file reads them or they act as an allow-list. Adding to a list is a security
// change: each entry must be unable to run code, load anything from outside the card, or react to what the viewer
// does. Cards may animate, but only on load or on a timer.

const set = (...names: string[]): ReadonlySet<string> => new Set(names);

/**
 * SVG elements, by local name, as a list the JSX runtime's types read (jsx/jsx-runtime.ts) and as the set the check
 * reads. No `<a>`, `<image>`, `<feImage>`, `<foreignObject>`, `<script>` or `<iframe>`. */
export const ELEMENT_NAMES = [
  "svg",
  "g",
  "defs",
  "title",
  "desc",
  "metadata",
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
] as const;
export const ELEMENTS: ReadonlySet<string> = new Set(ELEMENT_NAMES);

/** Elements that may hold text other than whitespace. */
export const TEXT_ELEMENTS = set("text", "tspan", "title", "desc", "metadata", "style");

/**
 * Elements whose children are limited: `<title>`, `<desc>`, `<metadata>` and `<style>` hold text only (an HTML page
 * that inlines a card reads elements inside `<title>` and `<desc>` as HTML), and text holds only text, `<tspan>` and animations.
 */
export const ALLOWED_CHILDREN: ReadonlyMap<string, ReadonlySet<string>> = new Map([
  ["title", set()],
  ["desc", set()],
  ["metadata", set()],
  ["style", set()],
  ["text", set("tspan", "animate", "animateTransform", "set")],
  ["tspan", set("tspan", "animate", "animateTransform", "set")],
]);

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
);

// Attributes handled by name in check-card.ts, each with its own form: `id` (see ID), `class` (class names), `d`
// (path data), `style` (declarations, as PROPERTIES allows), `href` (see HREF_ELEMENTS), `role` (see ROLES), `lang`
// (see LANGUAGE_TAG) and `aria-hidden` (`true` or `false`).

/** Attributes whose value is shown or read as text and never parsed as a reference. */
export const TEXT_ATTRIBUTES = set("aria-label");

/** Attributes holding a space-separated list of ids in the same card, each of which must exist. */
export const ID_LIST_ATTRIBUTES = set("aria-labelledby", "aria-describedby");

/** `role` values a static card can truthfully have: no widgets such as `button` or `link`. */
export const ROLES = set(
  "img",
  "none",
  "presentation",
  "group",
  "list",
  "listitem",
  "graphics-document",
  "graphics-symbol",
);

/** A language tag for `lang`, in BCP 47's general shape. */
export const LANGUAGE_TAG = /^[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*$/;

/** Units a number in a geometry attribute may have. */
export const ATTRIBUTE_UNITS = ["px", "em", "rem", "ex", "%"] as const;

/** Attributes holding a transform list, checked as the CSS `transform` property. */
export const TRANSFORM_ATTRIBUTES = set("transform", "gradientTransform", "patternTransform");

/**
 * Attributes of `<animate>`, `<animateTransform>` and `<set>`, besides `id` and `href`: what each holds. Timing values
 * are offsets from load or another animation's begin or end, never an event; `values`, `from`, `to` and `by` are
 * checked as the attribute being animated.
 */
export const ANIMATION_ATTRIBUTES: ReadonlyMap<string, "target" | "timing" | "duration" | "count" | "list" | "value"> =
  new Map([
    ["attributeName", "target"],
    ["begin", "timing"],
    ["end", "timing"],
    ["dur", "duration"],
    ["repeatDur", "duration"],
    ["repeatCount", "count"],
    ["keyTimes", "list"],
    ["keySplines", "list"],
    ["from", "value"],
    ["to", "value"],
    ["by", "value"],
    ["values", "value"],
  ]);

/** Keyword attributes of animation elements and the values each may take. */
export const ANIMATION_KEYWORDS: ReadonlyMap<string, ReadonlySet<string>> = new Map([
  ["fill", set("freeze", "remove")],
  ["calcMode", set("discrete", "linear", "paced", "spline")],
  ["additive", set("replace", "sum")],
  ["accumulate", set("none", "sum")],
  ["restart", set("always", "whenNotActive", "never")],
  ["type", set("translate", "scale", "rotate", "skewX", "skewY")],
]);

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

// Limits

/** A whole card, in bytes as UTF-8, both as given and as written out. */
export const MAX_CARD_BYTES = 1_048_576;
export const MAX_ELEMENTS = 4_000;
/** How deep elements, or CSS brackets, may nest. */
export const MAX_DEPTH = 32;
/** One embedded font's `data:` URL, in characters (about 300 KB of font). */
export const MAX_FONT_URL_CHARS = 400_000;
export const FONT_DATA_URL = /^data:font\/(?:woff2|woff|ttf|otf);base64,[A-Za-z0-9+/]+={0,2}$/;

/** An id, a class name, or the name an animation's timing refers to. */
export const ID_BODY = "[A-Za-z_][A-Za-z0-9_-]*";
export const ID = new RegExp(`^${ID_BODY}$`);
