// The card check: every card a run renders passes through here before it's written anywhere. It reads the card as
// a browser would (escapes and references decoded), applies the allow-lists in allow.ts to the tree, and on success
// returns the card written back out from the checked tree, which is the only form that may ship. Reading that output
// and writing it again must give the same bytes; if it doesn't, the check fails rather than ship something it didn't
// read. Violations name a rule and a line, never the text that broke it.

import {
  ANIMATABLE,
  ANIMATION_ELEMENTS,
  ELEMENTS,
  HREF_ELEMENTS,
  ID,
  KEYWORD_ATTRIBUTES,
  MAX_CARD_BYTES,
  MAX_ELEMENTS,
  NUMERIC_ATTRIBUTES,
  PRESENTATION_ATTRIBUTES,
  PROPERTIES,
  TEXT_ATTRIBUTES,
  TEXT_ELEMENTS,
  TRANSFORM_ATTRIBUTES,
  type ValueSpec,
} from "./allow.ts";
import { parseCss } from "./css.ts";
import { checkDeclarations, checkStylesheet, checkValue, type Report } from "./css-check.ts";
import { type CardRule, CardSyntaxError, type CardViolation } from "./violations.ts";
import { parseXml, writeXml, type XmlAttribute, type XmlElement } from "./xml.ts";

export interface CheckOptions {
  /** The `data:` URLs of the font subsets the build embedded. A font from anywhere else, user CSS included, fails. */
  readonly embeddedFonts?: readonly string[];
}

export type CardCheck =
  | { readonly ok: true; readonly svg: string }
  | { readonly ok: false; readonly violations: readonly CardViolation[] };

const NUMBER = "[-+]?(?:\\d+(?:\\.\\d*)?|\\.\\d+)(?:[eE][-+]?\\d+)?(?:px|em|rem|ex|%)?";
const NUMERIC = new RegExp(`^\\s*${NUMBER}(?:(?:\\s*,\\s*|\\s+)${NUMBER})*\\s*$`);
const NUMERIC_LIST = new RegExp(`^\\s*${NUMBER}(?:(?:\\s*[,;]\\s*|\\s+)${NUMBER})*\\s*;?\\s*$`);
const PATH_DATA = /^[MmZzLlHhVvCcSsQqTtAa0-9eE.,+\-\s]+$/;
const KEYWORDS = /^\s*[A-Za-z][A-Za-z0-9-]*(?:\s+[A-Za-z][A-Za-z0-9-]*)*\s*$/;
const CLASS = /^\s*[A-Za-z_][A-Za-z0-9_-]*(?:\s+[A-Za-z_][A-Za-z0-9_-]*)*\s*$/;
const CLOCK = "(?:(?:\\d+:)?\\d+:\\d{2}(?:\\.\\d+)?|\\d+(?:\\.\\d+)?(?:h|min|s|ms)?)";
/** A begin or end time: an offset from load, or another animation's begin or end. Never an event. */
const TIMING_VALUE = new RegExp(
  `^(?:[+-]?\\s*${CLOCK}|([A-Za-z_][A-Za-z0-9_-]*)\\.(?:begin|end)(?:\\s*[+-]\\s*${CLOCK})?)$`,
);
const DURATION = new RegExp(`^\\s*(?:${CLOCK}|indefinite)\\s*$`);
const REPEAT_COUNT = /^\s*(?:\d+(?:\.\d+)?|\.\d+|indefinite)\s*$/;
const ANIMATION_KEYWORDS: ReadonlyMap<string, RegExp> = new Map([
  ["fill", /^(?:freeze|remove)$/],
  ["calcMode", /^(?:discrete|linear|paced|spline)$/],
  ["additive", /^(?:replace|sum)$/],
  ["accumulate", /^(?:none|sum)$/],
  ["restart", /^(?:always|whenNotActive|never)$/],
  ["type", /^(?:translate|scale|rotate|skewX|skewY)$/],
]);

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
  };

  const elements = allElements(root);
  if (elements.length > MAX_ELEMENTS) return failed("element-count", 0);
  const ids = collectIds(elements, report);
  if (root.name !== "svg") report.add("element", root.line);
  checkElement(root, report);
  for (const r of references) if (!ids.has(r.id)) report.add("reference", r.line);
  if (violations.length > 0) return { ok: false, violations };

  const out = writeXml(root);
  try {
    if (writeXml(parseXml(out)) !== out) return failed("rewrite", 0);
  } catch {
    return failed("rewrite", 0);
  }
  return { ok: true, svg: out };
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
  if (element.name === "style") checkStyleElement(element, report);
  else {
    for (const child of element.children) {
      if (child.kind === "element") checkElement(child, report);
      else if (!TEXT_ELEMENTS.has(element.name) && child.text.trim() !== "") {
        report.add("text-outside-text", child.line);
      }
    }
  }
  if (ANIMATION_ELEMENTS.has(element.name)) checkAnimation(element, report);
  else for (const a of element.attributes) checkAttribute(element, a, report);
}

function checkStyleElement(element: XmlElement, report: Report): void {
  if (element.attributes.length > 0) report.add("attribute", element.line);
  let css = "";
  for (const child of element.children) {
    if (child.kind === "element") report.add("element", child.line);
    else css += child.text;
  }
  withCss(report, element.line, () => checkStylesheet(parseCss(css, element.line), report, element.line));
}

function checkAttribute(element: XmlElement, a: XmlAttribute, report: Report): void {
  const { name, value, line } = a;
  if (a.xlink || name === "href") {
    if (name !== "href" || !HREF_ELEMENTS.has(element.name)) report.add("attribute", line);
    else checkFragment(value, line, report);
    return;
  }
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
  const ok =
    name === "class"
      ? CLASS.test(value)
      : name === "d"
        ? PATH_DATA.test(value)
        : NUMERIC_ATTRIBUTES.has(name)
          ? NUMERIC.test(value)
          : KEYWORD_ATTRIBUTES.has(name)
            ? KEYWORDS.test(value)
            : TEXT_ATTRIBUTES.has(name)
              ? true
              : undefined;
  if (ok === undefined) report.add("attribute", line);
  else if (!ok) report.add("attribute-value", line);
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
    if (a.xlink || name === "href") {
      if (name === "href") checkFragment(value, line, report);
      else report.add("attribute", line);
      continue;
    }
    switch (name) {
      case "attributeName":
      case "id":
        break;
      case "begin":
      case "end":
        checkTiming(value, line, report);
        break;
      case "dur":
      case "repeatDur":
        if (!DURATION.test(value)) report.add("animation-timing", line);
        break;
      case "repeatCount":
        if (!REPEAT_COUNT.test(value)) report.add("animation-timing", line);
        break;
      case "keyTimes":
      case "keySplines":
        if (!NUMERIC_LIST.test(value)) report.add("attribute-value", line);
        break;
      case "from":
      case "to":
      case "by":
      case "values":
        if (targetOk && target !== undefined) checkAnimationValues(target.value, isTransform, value, line, report);
        break;
      default: {
        const keywords = ANIMATION_KEYWORDS.get(name);
        if (keywords === undefined) report.add("attribute", line);
        else if (!keywords.test(value)) report.add("attribute-value", line);
      }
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
  for (const part of value.split(";")) {
    if (part.trim() === "" && value.trim().endsWith(";")) continue;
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
  if (spec === undefined) throw new Error("allow.ts must list the transform property");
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
