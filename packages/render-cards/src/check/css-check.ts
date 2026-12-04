// Checks CSS in a card against the allow-lists: style sheets in `<style>`, `style` attributes, presentation
// attributes, and animation values that set a property. Everything is judged on parsed components, so an escape or
// an odd spelling can't slip a name past a list.

import { ELEMENTS, FONT_DATA_URL, ID, MAX_FONT_URL_CHARS } from "./allow.ts";
import {
  AT_RULES,
  BIDI_PROPERTIES,
  FONT_FACE_PROPERTIES,
  MEDIA_FEATURES,
  PROPERTIES,
  PSEUDO_CLASS_FUNCTIONS,
  PSEUDO_CLASSES,
  SELECTOR_DELIMS,
  UNITS,
  type ValueSpec,
} from "./allow-css.ts";
import type { CssComponent } from "./css.ts";
import type { CardRule } from "./violations.ts";

/** Where findings go: a rule broken, or a same-card reference that must turn out to exist. */
export interface Report {
  add(rule: CardRule, line: number): void;
  reference(id: string, line: number): void;
  /** The `data:` URLs of the fonts the build embedded; no other font source is allowed. */
  readonly embeddedFonts: ReadonlySet<string>;
  /** False for a user's own CSS, which may not declare fonts at all, not even one the build embedded. */
  readonly fontFaces: boolean;
  /** False for a user's own CSS, which may not set BIDI_PROPERTIES, so it can't undo the build's bidi paragraphs and isolation. */
  readonly bidiProperties: boolean;
}

type Items = readonly CssComponent[];

export function checkStylesheet(items: Items, report: Report, line: number, inMedia = false): void {
  let i = 0;
  while (i < items.length) {
    const item = items[i];
    if (item === undefined) break;
    if (item.type === "whitespace") {
      i++;
      continue;
    }
    const start = i;
    while (i < items.length && !isBlock(items[i], "{") && items[i]?.type !== "semicolon") i++;
    const ender = items[i];
    i++;
    if (ender === undefined || ender.type !== "block") {
      report.add(item.type === "at-keyword" ? "css-at-rule" : "css-syntax", line);
      return;
    }
    const prelude = items.slice(start, i - 1);
    if (item.type === "at-keyword")
      atRule(item.value.toLowerCase(), prelude.slice(1), ender.items, report, line, inMedia);
    else {
      checkSelector(prelude, report, line);
      checkDeclarations(ender.items, PROPERTIES, report, line);
    }
  }
}

function atRule(name: string, prelude: Items, block: Items, report: Report, line: number, inMedia: boolean): void {
  if (!AT_RULES.has(name) || inMedia) {
    report.add("css-at-rule", line);
  } else if (name === "font-face") {
    if (!report.fontFaces) report.add("font-source", line);
    if (prelude.some((c) => c.type !== "whitespace")) report.add("css-at-rule", line);
    checkDeclarations(block, FONT_FACE_PROPERTIES, report, line);
  } else if (name === "keyframes") {
    const named = prelude.filter((c) => c.type !== "whitespace");
    if (named.length !== 1 || named[0]?.type !== "ident") report.add("css-at-rule", line);
    checkKeyframes(block, report, line);
  } else {
    if (!isMediaQuery(prelude)) report.add("css-at-rule", line);
    checkStylesheet(block, report, line, true);
  }
}

/** `(feature: value)` conditions from MEDIA_FEATURES, joined by `and`. */
function isMediaQuery(prelude: Items): boolean {
  const parts = prelude.filter((c) => c.type !== "whitespace");
  if (parts.length === 0) return false;
  return (
    parts.every((part, k) => {
      if (k % 2 === 1) return part.type === "ident" && part.value.toLowerCase() === "and";
      if (!isBlock(part, "(")) return false;
      const inner = part.items.filter((c) => c.type !== "whitespace");
      const [feature, colon, value] = inner;
      return (
        inner.length === 3 &&
        feature?.type === "ident" &&
        colon?.type === "colon" &&
        value?.type === "ident" &&
        MEDIA_FEATURES.get(feature.value.toLowerCase())?.has(value.value.toLowerCase()) === true
      );
    }) && parts.length % 2 === 1
  );
}

function checkKeyframes(items: Items, report: Report, line: number): void {
  let i = 0;
  while (i < items.length) {
    const start = i;
    while (i < items.length && !isBlock(items[i], "{")) i++;
    const block = items[i];
    const selector = items.slice(start, i).filter((c) => c.type !== "whitespace");
    i++;
    if (block === undefined || block.type !== "block") {
      if (selector.length > 0) report.add("css-syntax", line);
      return;
    }
    const valid =
      selector.length > 0 &&
      selector.every((c, k) =>
        k % 2 === 1
          ? c.type === "comma"
          : c.type === "percentage" || (c.type === "ident" && ["from", "to"].includes(c.value.toLowerCase())),
      );
    if (!valid) report.add("css-selector", line);
    checkDeclarations(block.items, PROPERTIES, report, line);
  }
}

/** Type, class and id selectors, the static combinators, and structural pseudo-classes. */
export function checkSelector(prelude: Items, report: Report, line: number): void {
  if (!isAllowedSelector(prelude)) report.add("css-selector", line);
}

function isAllowedSelector(prelude: Items): boolean {
  if (!prelude.some((c) => c.type !== "whitespace" && c.type !== "comma")) return false;
  for (let k = 0; k < prelude.length; k++) {
    const c = prelude[k];
    if (c === undefined) break;
    const next = prelude[k + 1];
    if (c.type === "whitespace" || c.type === "comma") continue;
    if (c.type === "ident") {
      if (!ELEMENTS.has(c.value)) return false;
    } else if (c.type === "hash") {
      if (!ID.test(c.value)) return false;
    } else if (c.type === "delim" && c.value === ".") {
      if (next?.type !== "ident" || !ID.test(next.value)) return false;
      k++;
    } else if (c.type === "delim" && SELECTOR_DELIMS.has(c.value)) {
      // the universal selector, and combinators that don't depend on the viewer
    } else if (c.type === "colon") {
      const structural =
        (next?.type === "ident" && PSEUDO_CLASSES.has(next.value.toLowerCase())) ||
        (next?.type === "call" && PSEUDO_CLASS_FUNCTIONS.has(next.name.toLowerCase()) && isAnPlusB(next.items));
      if (!structural) return false;
      k++;
    } else return false;
  }
  return true;
}

/** The argument of `:nth-child()` and its kin: `odd`, `even`, or a formula such as `2n+1`. */
function isAnPlusB(items: Items): boolean {
  return items.every(
    (c) =>
      c.type === "whitespace" ||
      c.type === "number" ||
      (c.type === "dimension" && /^n(?:-\d*)?$/i.test(c.unit)) ||
      (c.type === "ident" && /^(?:odd|even|-?n(?:-\d*)?)$/i.test(c.value)) ||
      (c.type === "delim" && (c.value === "+" || c.value === "-")),
  );
}

export function checkDeclarations(
  items: Items,
  allowed: ReadonlyMap<string, ValueSpec>,
  report: Report,
  line: number,
): void {
  let start = 0;
  for (let k = 0; k <= items.length; k++) {
    if (k < items.length && items[k]?.type !== "semicolon") continue;
    const part = trim(items.slice(start, k));
    start = k + 1;
    if (part.length === 0) continue;
    const [name, ...rest] = part;
    const value = trim(dropLeading(rest, "whitespace"));
    if (name?.type !== "ident" || value[0]?.type !== "colon") {
      report.add("css-syntax", line);
      continue;
    }
    const property = name.value.toLowerCase();
    const spec = allowed.get(property);
    if (spec === undefined || (!report.bidiProperties && BIDI_PROPERTIES.has(property))) {
      report.add("css-property", line);
      continue;
    }
    checkValue(value.slice(1), spec, report, line);
  }
}

/** A property's value: tokens it may hold, functions from its spec, and URLs as its spec allows. */
export function checkValue(items: Items, spec: ValueSpec, report: Report, line: number): void {
  if (spec.keywords !== undefined) {
    const words = items.filter((c) => c.type !== "whitespace");
    const only = words[0];
    if (words.length !== 1 || only?.type !== "ident" || !spec.keywords.has(only.value.toLowerCase())) {
      report.add("css-value", line);
    }
    return;
  }
  for (const c of items) {
    switch (c.type) {
      case "whitespace":
      case "comma":
      case "number":
      case "percentage":
      case "hash":
        break;
      case "dimension":
        if (!UNITS.has(c.unit.toLowerCase())) report.add("css-value", line);
        break;
      case "ident":
        if (c.value.startsWith("--")) report.add("css-value", line);
        break;
      case "string":
        if (!spec.strings) report.add("css-value", line);
        break;
      case "delim":
        if (c.value !== "/") report.add("css-value", line);
        break;
      case "url":
        checkUrl(c.value, spec, report, line);
        break;
      case "call": {
        const name = c.name.toLowerCase();
        if (name === "url") {
          const args = c.items.filter((a) => a.type !== "whitespace");
          const only = args[0];
          if (args.length === 1 && only?.type === "string") checkUrl(only.value, spec, report, line);
          else report.add("css-url", line);
        } else if (!spec.functions.has(name)) report.add("css-function", line);
        else if (name === "format") {
          if (c.items.some((a) => a.type !== "whitespace" && a.type !== "string")) report.add("css-value", line);
        } else checkValue(c.items, { ...spec, strings: false }, report, line);
        break;
      }
      default:
        report.add("css-value", line);
    }
  }
}

function checkUrl(url: string, spec: ValueSpec, report: Report, line: number): void {
  if (spec.urls === "fragment" && url.startsWith("#") && ID.test(url.slice(1))) {
    report.reference(url.slice(1), line);
  } else if (spec.urls === "font") {
    const ok = url.length <= MAX_FONT_URL_CHARS && FONT_DATA_URL.test(url) && report.embeddedFonts.has(url);
    if (!ok) report.add("font-source", line);
  } else report.add("css-url", line);
}

function isBlock(c: CssComponent | undefined, open: "(" | "{"): c is Extract<CssComponent, { type: "block" }> {
  return c?.type === "block" && c.open === open;
}

function dropLeading(items: Items, type: CssComponent["type"]): Items {
  let k = 0;
  while (items[k]?.type === type) k++;
  return items.slice(k);
}

function trim(items: Items): Items {
  let end = items.length;
  while (end > 0 && items[end - 1]?.type === "whitespace") end--;
  return dropLeading(items.slice(0, end), "whitespace");
}
