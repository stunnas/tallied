// The card check: every card a run renders must pass through here before it's written anywhere. It reads the card as
// a browser would (escapes and references decoded), applies the allow-lists in allow.ts and allow-css.ts to the tree,
// and on success returns the card written back out from the checked tree, which is the only form that may ship. Reading that output
// and writing it again must give the same bytes; if it doesn't, the check fails rather than ship something it didn't
// read. Violations name a rule and a line, never the text that broke it.

import {
  ALLOWED_CHILDREN,
  ANIMATABLE,
  ANIMATION_ATTRIBUTES,
  ANIMATION_ELEMENTS,
  ANIMATION_KEYWORDS,
  ATTRIBUTE_UNITS,
  ELEMENTS,
  HREF_ELEMENTS,
  ID,
  ID_BODY,
  ID_LIST_ATTRIBUTES,
  KEYWORD_ATTRIBUTES,
  LANGUAGE_TAG,
  MAX_CARD_BYTES,
  MAX_ELEMENTS,
  NUMERIC_ATTRIBUTES,
  ROLES,
  TEXT_ATTRIBUTES,
  TEXT_ELEMENTS,
  TRANSFORM_ATTRIBUTES,
} from "./allow.ts";
import { PRESENTATION_ATTRIBUTES, PROPERTIES, type ValueSpec } from "./allow-css.ts";
import { NUMBER_PATTERN, parseCss } from "./css.ts";
import { checkDeclarations, checkStylesheet, checkValue, type Report } from "./css-check.ts";
import { type CardRule, CardSyntaxError, type CardViolation } from "./violations.ts";
import { parseXml, writeXml, type XmlAttribute, type XmlElement } from "./xml.ts";

export interface CheckOptions {
  /** The `data:` URLs of the font subsets the build embedded. A font from anywhere else fails. */
  readonly embeddedFonts?: readonly string[];
}

export type CardCheck =
  | { readonly ok: true; readonly svg: string }
  | { readonly ok: false; readonly violations: readonly CardViolation[] };

/** A number in a geometry attribute: CSS's number grammar, with the units ATTRIBUTE_UNITS lists. */
const NUMBER = `${NUMBER_PATTERN}(?:${ATTRIBUTE_UNITS.join("|")})?`;
const NUMERIC = new RegExp(`^\\s*${NUMBER}(?:(?:\\s*,\\s*|\\s+)${NUMBER})*\\s*$`);
const NUMERIC_LIST = new RegExp(`^\\s*${NUMBER}(?:(?:\\s*[,;]\\s*|\\s+)${NUMBER})*\\s*;?\\s*$`);
const PATH_DATA = /^[MmZzLlHhVvCcSsQqTtAa0-9eE.,+\-\s]+$/;
const KEYWORDS = /^\s*[A-Za-z][A-Za-z0-9-]*(?:\s+[A-Za-z][A-Za-z0-9-]*)*\s*$/;
const CLASS = new RegExp(`^\\s*${ID_BODY}(?:\\s+${ID_BODY})*\\s*$`);
const CLOCK = "(?:(?:\\d+:)?\\d+:\\d{2}(?:\\.\\d+)?|\\d+(?:\\.\\d+)?(?:h|min|s|ms)?)";
/** A begin or end time: an offset from load, or another animation's begin or end. Never an event. */
const TIMING_VALUE = new RegExp(`^(?:[+-]?\\s*${CLOCK}|(${ID_BODY})\\.(?:begin|end)(?:\\s*[+-]\\s*${CLOCK})?)$`);
const DURATION = new RegExp(`^\\s*(?:${CLOCK}|indefinite)\\s*$`);
const REPEAT_COUNT = /^\s*(?:\d+(?:\.\d+)?|\.\d+|indefinite)\s*$/;

export function checkCard(svg: string, options: CheckOptions = {}): CardCheck {
  if (new TextEncoder().encode(svg).length > MAX_CARD_BYTES) return failed("size", 0);
  let root: XmlElement;
  try {
    root = parseXml(svg);
  } catch (error) {
    if (error instanceof CardSyntaxError) return failed(error.rule, error.line);
    throw error;
  }

  const violations: CardViolation[] = [];
  const references: { id: string; line: number }[] = [];
  const report: Report = {
    add: (rule, line) => violations.push({ rule, line }),
    reference: (id, line) => references.push({ id, line }),
    embeddedFonts: new Set(options.embeddedFonts ?? []),
    fontFaces: true,
    bidiProperties: true,
  };

  const elements = allElements(root);
  if (elements.length > MAX_ELEMENTS) return failed("element-count", 0);
  const ids = collectIds(elements, report);
  if (root.name !== "svg") report.add("element", root.line);
  checkElement(root, report);
  for (const r of references) if (!ids.has(r.id)) report.add("reference", r.line);
  if (violations.length > 0) return { ok: false, violations };

  // Writing out escapes again, so the card that ships can be larger than the card given: both are capped.
  const out = writeXml(root);
  if (new TextEncoder().encode(out).length > MAX_CARD_BYTES) return failed("size", 0);
  // No input is known to reach this: it guards the writer and reader against drifting apart.
  try {
    if (writeXml(parseXml(out)) !== out) return failed("rewrite", 0);
  } catch (error) {
    if (!(error instanceof CardSyntaxError)) throw error;
    return failed("rewrite", 0);
  }
  return { ok: true, svg: out };
}

/**
 * Checks a user's own CSS on its own, before it goes into a card: the card check can't tell it from the build's CSS
 * once it's there. On top of the card rules, user CSS may not declare a font at all, not even one the build embedded,
 * nor set `direction` or `unicode-bidi`, so it can't undo the build's bidi paragraphs and isolation (Line and its isolated parts).
 * References to ids are checked later, with the card. Every violation is reported at line 1, the start of the CSS.
 */
export function checkUserCss(css: string): CardViolation[] {
  const violations: CardViolation[] = [];
  const report: Report = {
    add: (rule, line) => violations.push({ rule, line }),
    reference: () => {},
    embeddedFonts: new Set(),
    fontFaces: false,
    bidiProperties: false,
  };
  withCss(report, 1, () => checkStylesheet(parseCss(css, 1), report, 1));
  return violations;
}

function failed(rule: CardRule, line: number): CardCheck {
  return { ok: false, violations: [{ rule, line }] };
}

function allElements(root: XmlElement): XmlElement[] {
  const out: XmlElement[] = [];
  const visit = (e: XmlElement) => {
    out.push(e);
    for (const c of e.children) if (c.kind === "element") visit(c);
  };
  visit(root);
  return out;
}

function collectIds(elements: readonly XmlElement[], report: Report): Set<string> {
  const ids = new Set<string>();
  for (const e of elements) {
    for (const a of e.attributes) {
      if (a.xlink || a.name !== "id") continue;
      if (!ID.test(a.value)) report.add("attribute-value", a.line);
      else if (ids.has(a.value)) report.add("duplicate-id", a.line);
      ids.add(a.value);
    }
  }
  return ids;
}

function checkElement(element: XmlElement, report: Report): void {
  if (!ELEMENTS.has(element.name)) {
    report.add("element", element.line);
    return;
  }
  const allowedChildren = ALLOWED_CHILDREN.get(element.name);
  for (const child of element.children) {
    if (child.kind === "text") {
      if (!TEXT_ELEMENTS.has(element.name) && child.text.trim() !== "") report.add("text-outside-text", child.line);
    } else if (allowedChildren !== undefined && !allowedChildren.has(child.name)) {
      report.add("element", child.line);
    } else checkElement(child, report);
  }
  if (element.name === "style") checkStyleElement(element, report);
  if (ANIMATION_ELEMENTS.has(element.name)) checkAnimation(element, report);
  else for (const a of element.attributes) checkAttribute(element, a, report);
}

function checkStyleElement(element: XmlElement, report: Report): void {
  if (element.attributes.length > 0) report.add("attribute", element.line);
  const css = element.children.map((c) => (c.kind === "text" ? c.text : "")).join("");
  withCss(report, element.line, () => checkStylesheet(parseCss(css, element.line), report, element.line));
}

function checkAttribute(element: XmlElement, a: XmlAttribute, report: Report): void {
  const { name, value, line } = a;
  if (checkHref(element, a, report)) return;
  if (name === "id") return; // checked with the others in collectIds
  const presentation = PRESENTATION_ATTRIBUTES.get(name);
  if (presentation !== undefined || TRANSFORM_ATTRIBUTES.has(name)) {
    checkCssValue(value, presentation ?? transformSpec(), line, report);
    return;
  }
  if (name === "style") {
    withCss(report, line, () => checkDeclarations(parseCss(value, line), PROPERTIES, report, line));
    return;
  }
  if (ID_LIST_ATTRIBUTES.has(name)) {
    const ids = value.trim().split(/\s+/);
    for (const id of ids) {
      if (ID.test(id)) report.reference(id, line);
      else report.add("attribute-value", line);
    }
    return;
  }
  const ok = valueMatches(name, value);
  if (ok === undefined) report.add("attribute", line);
  else if (!ok) report.add("attribute-value", line);
}

/**
 * Checks `href` and every `xlink:` attribute: only `href` is allowed, only on HREF_ELEMENTS, and only as a same-card
 * fragment. Returns false for any other attribute, which the caller checks.
 */
function checkHref(element: XmlElement, a: XmlAttribute, report: Report): boolean {
  if (!a.xlink && a.name !== "href") return false;
  if (a.name === "href" && HREF_ELEMENTS.has(element.name)) checkFragment(a.value, a.line, report);
  else report.add("attribute", a.line);
  return true;
}

/**
 * Whether a plain attribute's value has its attribute's form, or undefined when the attribute isn't allowed. The
 * attributes handled by name here are listed in a comment in allow.ts: keep the two in step.
 */
function valueMatches(name: string, value: string): boolean | undefined {
  if (name === "class") return CLASS.test(value);
  if (name === "d") return PATH_DATA.test(value);
  if (name === "role") return ROLES.has(value.trim());
  if (name === "aria-hidden") return value === "true" || value === "false";
  if (name === "lang") return LANGUAGE_TAG.test(value);
  if (NUMERIC_ATTRIBUTES.has(name)) return NUMERIC.test(value);
  if (KEYWORD_ATTRIBUTES.has(name)) return KEYWORDS.test(value);
  if (TEXT_ATTRIBUTES.has(name)) return true;
  return undefined;
}

/**
 * `<animate>`, `<animateTransform>` and `<set>`: what they may change (ANIMATABLE, or a transform), when they may start
 * or end (on load, after a delay, or when another animation begins or ends; never on an event), and every value they
 * may set, checked as the attribute they set.
 */
function checkAnimation(element: XmlElement, report: Report): void {
  const target = element.attributes.find((a) => !a.xlink && a.name === "attributeName");
  const isTransform = element.name === "animateTransform";
  const targetOk = target !== undefined && (isTransform ? target.value === "transform" : ANIMATABLE.has(target.value));
  if (!targetOk) report.add("animation-target", target?.line ?? element.line);

  for (const a of element.attributes) {
    const { name, value, line } = a;
    if (checkHref(element, a, report)) continue;
    if (name === "id") continue;
    const kind = ANIMATION_ATTRIBUTES.get(name);
    if (kind === undefined) {
      const keywords = ANIMATION_KEYWORDS.get(name);
      if (keywords === undefined) report.add("attribute", line);
      else if (!keywords.has(value.trim())) report.add("attribute-value", line);
    } else if (kind === "timing") checkTiming(value, line, report);
    else if (kind === "duration") {
      if (!DURATION.test(value)) report.add("animation-timing", line);
    } else if (kind === "count") {
      if (!REPEAT_COUNT.test(value)) report.add("animation-timing", line);
    } else if (kind === "list") {
      if (!NUMERIC_LIST.test(value)) report.add("attribute-value", line);
    } else if (kind === "value" && targetOk && target !== undefined) {
      checkAnimationValues(target.value, isTransform, value, line, report);
    }
  }
}

function checkTiming(value: string, line: number, report: Report): void {
  for (const part of value.split(";")) {
    const m = TIMING_VALUE.exec(part.trim());
    if (m === null) report.add("animation-timing", line);
    else if (m[1] !== undefined) report.reference(m[1], line);
  }
}

function checkAnimationValues(target: string, isTransform: boolean, value: string, line: number, report: Report) {
  const parts = value.split(";");
  for (const [k, part] of parts.entries()) {
    // A list may end with ";"; an empty entry anywhere else is refused.
    if (part.trim() === "") {
      if (k !== parts.length - 1 || k === 0) report.add("attribute-value", line);
      continue;
    }
    if (isTransform) {
      if (!NUMERIC.test(part)) report.add("attribute-value", line);
      continue;
    }
    if (target === "d") {
      if (!PATH_DATA.test(part)) report.add("attribute-value", line);
      continue;
    }
    const spec = PRESENTATION_ATTRIBUTES.get(target);
    if (spec !== undefined) checkCssValue(part, spec, line, report);
    else if (!NUMERIC.test(part)) report.add("attribute-value", line);
  }
}

function checkFragment(value: string, line: number, report: Report): void {
  if (value.startsWith("#") && ID.test(value.slice(1))) report.reference(value.slice(1), line);
  else report.add("reference", line);
}

function checkCssValue(value: string, spec: ValueSpec, line: number, report: Report): void {
  withCss(report, line, () => checkValue(parseCss(value, line), spec, report, line));
}

function transformSpec(): ValueSpec {
  const spec = PROPERTIES.get("transform");
  if (spec === undefined) throw new Error("allow-css.ts must list the transform property");
  return spec;
}

/** Runs a CSS check, turning a parse failure into a violation at this line. */
function withCss(report: Report, line: number, run: () => void): void {
  try {
    run();
  } catch (error) {
    if (!(error instanceof CardSyntaxError)) throw error;
    report.add(error.rule, line);
  }
}
