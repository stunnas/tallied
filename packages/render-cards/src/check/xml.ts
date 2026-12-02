// A strict reader and writer for the XML a card may be. It reads a smaller language than XML on purpose: anything
// a browser could read more than one way, or that can pull in other content, is refused rather than interpreted.
// Refused: comments, CDATA sections, processing instructions (the XML declaration included), DOCTYPE and so entity
// declarations, entities other than XML's five and character references, characters XML can't hold, a raw carriage
// return, nesting deeper than MAX_DEPTH, and every namespace but two. The root declares `xmlns` as the SVG namespace and may declare `xlink` as the
// XLink namespace; no other element declares anything, elements take no prefix (so all are SVG), and an attribute's
// only prefix is `xlink`. `xml:` attributes are refused. Text and attribute values come back with references decoded,
// and attribute values have literal tabs and line breaks turned into spaces, as an XML parser does.

import { escapeAttribute, escapeText, isXmlChar } from "../escape.ts";
import { MAX_DEPTH } from "./allow.ts";
import { CardSyntaxError } from "./violations.ts";

export const SVG_NS = "http://www.w3.org/2000/svg";
export const XLINK_NS = "http://www.w3.org/1999/xlink";

export interface XmlAttribute {
  /** True for `xlink:` attributes; every other attribute has no namespace. */
  readonly xlink: boolean;
  readonly name: string;
  readonly value: string;
  readonly line: number;
}

export interface XmlElement {
  readonly kind: "element";
  /** The local name; every element is in the SVG namespace. */
  readonly name: string;
  readonly attributes: readonly XmlAttribute[];
  readonly children: readonly XmlNode[];
  readonly line: number;
}

export interface XmlText {
  readonly kind: "text";
  readonly text: string;
  readonly line: number;
}

export type XmlNode = XmlElement | XmlText;

const NAME = /[A-Za-z_][A-Za-z0-9_.-]*(?::[A-Za-z_][A-Za-z0-9_.-]*)?/y;
/** How far to look for a reference's `;`: a scan bound, longer than any reference the patterns below accept. */
const REFERENCE_SCAN = 12;
const PREDEFINED: Record<string, string> = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" };

/** Reads a whole card. Throws CardSyntaxError on anything outside the language above. */
export function parseXml(source: string): XmlElement {
  return new Reader(source).document();
}

class Reader {
  private readonly s: string;
  private i = 0;
  private line = 1;
  /** Whether the root declared the `xlink` prefix. */
  private xlink = false;

  constructor(source: string) {
    this.s = source;
  }

  document(): XmlElement {
    this.whitespace();
    if (!this.s.startsWith("<", this.i)) this.fail("xml-syntax");
    this.refuseMarkupDeclarations();
    const root = this.element(1);
    this.whitespace();
    if (this.i < this.s.length) {
      this.refuseMarkupDeclarations();
      this.fail("xml-syntax");
    }
    return root;
  }

  private element(depth: number): XmlElement {
    const isRoot = depth === 1;
    if (depth > MAX_DEPTH) this.fail("nesting");
    const line = this.line;
    this.expect("<");
    const qname = this.name();
    const attributes: XmlAttribute[] = [];
    const seen = new Set<string>();
    let declaresSvg = false;
    let declaresXlink = false;
    for (;;) {
      const hadSpace = this.whitespace();
      const c = this.s.charAt(this.i);
      if (c === ">" || c === "/") break;
      if (!hadSpace) this.fail("xml-syntax");
      const attrLine = this.line;
      const attrName = this.name();
      this.whitespace();
      this.expect("=");
      this.whitespace();
      const value = this.attributeValue();
      if (seen.has(attrName)) this.fail("xml-syntax");
      seen.add(attrName);
      if (attrName === "xmlns" || attrName.startsWith("xmlns:")) {
        if (!isRoot) this.fail("namespace");
        if (attrName === "xmlns" && value === SVG_NS) declaresSvg = true;
        else if (attrName === "xmlns:xlink" && value === XLINK_NS) declaresXlink = true;
        else this.fail("namespace");
        continue;
      }
      const colon = attrName.indexOf(":");
      if (colon < 0) {
        attributes.push({ xlink: false, name: attrName, value, line: attrLine });
        continue;
      }
      const prefix = attrName.slice(0, colon);
      if (prefix === "xml") this.fail("xml-attribute");
      if (prefix !== "xlink") this.fail("namespace");
      attributes.push({ xlink: true, name: attrName.slice(colon + 1), value, line: attrLine });
    }
    if (qname.includes(":")) this.fail("namespace");
    if (isRoot) {
      if (!declaresSvg) this.fail("namespace");
      this.xlink = declaresXlink;
    }
    // The root's own xlink declaration may come after its first use, so this is checked once its attributes are read.
    if (!this.xlink && attributes.some((a) => a.xlink)) this.fail("namespace");
    if (this.s.startsWith("/>", this.i)) {
      this.i += 2;
      return { kind: "element", name: qname, attributes, children: [], line };
    }
    this.expect(">");
    const children: XmlNode[] = [];
    for (;;) {
      if (this.i >= this.s.length) this.fail("xml-syntax");
      if (this.s.startsWith("</", this.i)) break;
      if (this.s.startsWith("<", this.i)) {
        this.refuseMarkupDeclarations();
        children.push(this.element(depth + 1));
      } else {
        children.push(this.text());
      }
    }
    this.i += 2;
    if (this.name() !== qname) this.fail("xml-syntax");
    this.whitespace();
    this.expect(">");
    return { kind: "element", name: qname, attributes, children, line };
  }

  private text(): XmlText {
    const line = this.line;
    let out = "";
    while (this.i < this.s.length && this.s.charAt(this.i) !== "<") {
      if (this.s.startsWith("]]>", this.i)) this.fail("xml-syntax");
      const c = this.s.charAt(this.i);
      out += c === "&" ? this.reference() : this.char();
    }
    return { kind: "text", text: out, line };
  }

  private attributeValue(): string {
    const quote = this.s.charAt(this.i);
    if (quote !== '"' && quote !== "'") this.fail("xml-syntax");
    this.i++;
    let out = "";
    for (;;) {
      if (this.i >= this.s.length) this.fail("xml-syntax");
      const c = this.s.charAt(this.i);
      if (c === quote) break;
      if (c === "<") this.fail("xml-syntax");
      if (c === "&") out += this.reference();
      else {
        const read = this.char();
        out += read === "\t" || read === "\n" ? " " : read;
      }
    }
    this.i++;
    return out;
  }

  /** One character as written, refusing those XML can't hold and a raw carriage return. */
  private char(): string {
    const code = this.s.codePointAt(this.i) ?? 0;
    const c = String.fromCodePoint(code);
    if (code === 13 || !isXmlChar(code)) this.fail("xml-character");
    if (code === 10) this.line++;
    this.i += c.length;
    return c;
  }

  private reference(): string {
    const end = this.s.indexOf(";", this.i);
    if (end < 0 || end - this.i > REFERENCE_SCAN) this.fail("xml-entity");
    const body = this.s.slice(this.i + 1, end);
    this.i = end + 1;
    const named = PREDEFINED[body];
    if (named !== undefined) return named;
    let code: number;
    if (/^#x[0-9a-fA-F]{1,6}$/.test(body)) code = Number.parseInt(body.slice(2), 16);
    else if (/^#[0-9]{1,7}$/.test(body)) code = Number.parseInt(body.slice(1), 10);
    else return this.fail("xml-entity");
    if (!isXmlChar(code)) this.fail("xml-character");
    return String.fromCodePoint(code);
  }

  /** Comments, CDATA, processing instructions and DOCTYPE each get their own rule, so a test can tell them apart. */
  private refuseMarkupDeclarations(): void {
    const rest = this.s.slice(this.i, this.i + 9);
    if (rest.startsWith("<!--")) this.fail("xml-comment");
    if (rest.startsWith("<![CDATA[")) this.fail("xml-cdata");
    if (rest.startsWith("<?")) this.fail("xml-processing-instruction");
    if (rest.toUpperCase().startsWith("<!DOCTYPE")) this.fail("xml-doctype");
    if (rest.startsWith("<!")) this.fail("xml-syntax");
  }

  private name(): string {
    NAME.lastIndex = this.i;
    const m = NAME.exec(this.s);
    if (m === null) return this.fail("xml-syntax");
    this.i += m[0].length;
    return m[0];
  }

  private whitespace(): boolean {
    const start = this.i;
    for (;;) {
      const c = this.s.charAt(this.i);
      if (c === " " || c === "\t") this.i++;
      else if (c === "\n") {
        this.i++;
        this.line++;
      } else if (c === "\r") this.fail("xml-character");
      else break;
    }
    return this.i > start;
  }

  private expect(text: string): void {
    if (!this.s.startsWith(text, this.i)) this.fail("xml-syntax");
    this.i += text.length;
  }

  private fail(rule: ConstructorParameters<typeof CardSyntaxError>[0]): never {
    throw new CardSyntaxError(rule, this.line);
  }
}

/**
 * Writes a tree back out in one fixed form: the namespace declarations on the root, attributes in their order, every
 * special character escaped, and empty elements self-closed. Reading what this writes and writing it again gives the
 * same bytes.
 */
export function writeXml(root: XmlElement): string {
  const usesXlink = someXlink(root);
  return write(root, usesXlink ? ` xmlns="${SVG_NS}" xmlns:xlink="${XLINK_NS}"` : ` xmlns="${SVG_NS}"`);
}

function write(element: XmlElement, declarations: string): string {
  const attributes = element.attributes
    .map((a) => ` ${a.xlink ? "xlink:" : ""}${a.name}="${escapeAttribute(a.value)}"`)
    .join("");
  const open = `<${element.name}${declarations}${attributes}`;
  if (element.children.length === 0) return `${open}/>`;
  const inner = element.children.map((c) => (c.kind === "text" ? escapeText(c.text) : write(c, ""))).join("");
  return `${open}>${inner}</${element.name}>`;
}

function someXlink(element: XmlElement): boolean {
  return element.attributes.some((a) => a.xlink) || element.children.some((c) => c.kind === "element" && someXlink(c));
}
