// Turns a JSX tree (jsx-runtime.ts) into an SVG string. Every text child and attribute value goes through the escaping
// module, so outside text can't become markup, and the renderer refuses, as it builds, what the card check would
// refuse later: an element the check doesn't allow, an event handler, and a link to anywhere but an element of the
// same card. The check still runs on every card; this only makes a mistake fail where it's made.

import { ELEMENTS, ID_BODY } from "../check/allow.ts";
import { escapeAttribute, escapeText } from "../escape.ts";
import type { Child, Css, Node } from "./jsx-runtime.ts";

export type { Child, Css } from "./jsx-runtime.ts";

const NAME = /^[A-Za-z][A-Za-z0-9:_-]*$/;
const SAME_CARD = new RegExp(`^#${ID_BODY}$`);

/** Marks a string as the text of a `<style>` element. */
export function css(text: string): Css {
  return { css: text };
}

function isNode(child: unknown): child is Node {
  return typeof child === "object" && child !== null && "type" in child && "props" in child;
}

function isCss(child: unknown): child is Css {
  return typeof child === "object" && child !== null && "css" in child && Object.keys(child).length === 1;
}

function attribute(element: string, name: string, value: unknown): string {
  if (value === false || value === null || value === undefined) return "";
  if (!NAME.test(name)) throw new Error(`"${name}" isn't an attribute name`);
  if (/^on/i.test(name)) throw new Error(`<${element}> can't have an event handler (${name})`);
  if (value === true) return ` ${name}="${name}"`;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new Error(`<${element} ${name}> isn't a finite number`);
    return ` ${name}="${round(value)}"`;
  }
  if (typeof value !== "string") throw new Error(`<${element} ${name}> must be a string or a number`);
  if ((name === "href" || name === "xlink:href") && !SAME_CARD.test(value)) {
    throw new Error(`<${element} ${name}> may only point at an element of the same card`);
  }
  return ` ${name}="${escapeAttribute(value)}"`;
}

/** Numbers to at most three decimals, without a trailing ".000", so cards stay small and stable. */
export function round(value: number): string {
  const rounded = Math.round(value * 1000) / 1000;
  return Object.is(rounded, -0) ? "0" : String(rounded);
}

function render(child: Child, parent: string): string {
  if (child === null || child === undefined || typeof child === "boolean") return "";
  if (typeof child === "string") return escapeText(child);
  if (typeof child === "number") return round(child);
  if (Array.isArray(child)) return child.map((c) => render(c, parent)).join("");
  if (isCss(child)) {
    if (parent !== "style") throw new Error("css() may only be a child of <style>");
    return escapeText(child.css);
  }
  if (!isNode(child)) throw new Error("a card's tree holds only elements, text, numbers and css()");
  const { type, props } = child;
  if (typeof type === "function") return render((type as (p: unknown) => Child)(props), parent);
  if (!ELEMENTS.has(type)) throw new Error(`<${type}> isn't an element a card may hold`);
  const { children, ...attributes } = props;
  const attrs = Object.entries(attributes)
    .filter(([name]) => name !== "key")
    .map(([name, value]) => attribute(type, name, value))
    .join("");
  const inner = render(children, type);
  return inner === "" ? `<${type}${attrs}/>` : `<${type}${attrs}>${inner}</${type}>`;
}

/** The tree as SVG markup. The root should be an `<svg>` element; render.ts adds nothing around it. */
export function renderSvg(tree: Child): string {
  return render(tree, "");
}
