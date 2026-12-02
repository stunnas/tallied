// The injection test: outside text can't become markup, and nothing a card may not hold gets through the check. It
// runs against the stub layout now; the card renderer that replaces the stub must pass the same cases unchanged.

import { describe, expect, test } from "bun:test";
import { MAX_CARD_BYTES, MAX_ELEMENTS } from "./check/allow.ts";
import { type CardCheck, type CheckOptions, checkCard } from "./check/check-card.ts";
import type { CardRule } from "./check/violations.ts";
import { isXmlChar, parseXml, type XmlElement } from "./check/xml.ts";
import { renderStubCard, renderStubLayout } from "./stub-layout.ts";

const SVG = 'xmlns="http://www.w3.org/2000/svg"';
const XLINK = 'xmlns:xlink="http://www.w3.org/1999/xlink"';
const FONT = "data:font/woff2;base64,d09GMgABAAAAAA==";
const OPTIONS: CheckOptions = { embeddedFonts: [FONT] };

/** A card with `body` inside the root, and an element with id "t" for animations and references to point at. */
function card(body: string, rootAttributes = ""): string {
  return `<svg ${SVG}${rootAttributes} viewBox="0 0 10 10"><rect id="t" width="10" height="10"/>${body}</svg>`;
}

function rules(result: CardCheck): CardRule[] {
  return result.ok ? [] : result.violations.map((v) => v.rule);
}

function expectRefused(svg: string, rule: CardRule, options: CheckOptions = OPTIONS) {
  const result = checkCard(svg, options);
  expect(result.ok).toBe(false);
  expect(rules(result)).toContain(rule);
}

function expectPassed(svg: string, options: CheckOptions = OPTIONS): string {
  const result = checkCard(svg, options);
  expect(rules(result)).toEqual([]);
  if (!result.ok) throw new Error("unreachable");
  return result.svg;
}

/** A name as a card shows it: characters XML can't hold become U+FFFD, as escape.ts says. */
function asShown(name: string): string {
  let out = "";
  for (const c of name) out += isXmlChar(c.codePointAt(0) ?? 0) ? c : "\ufffd";
  return out;
}

/** Every text node under the element, in order. */
function textOf(element: XmlElement): string {
  return element.children.map((c) => (c.kind === "text" ? c.text : textOf(c))).join("");
}

function find(element: XmlElement, name: string): XmlElement[] {
  const out = element.name === name ? [element] : [];
  for (const c of element.children) if (c.kind === "element") out.push(...find(c, name));
  return out;
}

const CRAFTED_NAMES = [
  "</text><script>alert(1)</script>",
  '"><image href="https://example.com/x.png"/>',
  "' onload='alert(1)",
  "&lt;script&gt;",
  "]]><!-- x -->",
  "{}</style><style>*{fill:url(https://example.com)}",
  "line\nbreak\ttab\rreturn",
  "control\u0000\u001b￾ chars",
  "lone \ud800 surrogate",
  "emoji \u{1f600} and ‮ override",
];

describe("outside text stays text", () => {
  test.each(CRAFTED_NAMES)("a repo name %p passes the check and shows exactly as text", (name) => {
    const svg = expectPassed(renderStubLayout({ title: name, rows: [{ label: name, value: name }] }));
    const root = parseXml(svg);
    expect(find(root, "script")).toEqual([]);
    expect(find(root, "image")).toEqual([]);
    expect(find(root, "style")).toHaveLength(1);
    const shown = asShown(name);
    const title = find(root, "title")[0];
    expect(title === undefined ? undefined : textOf(title)).toBe(shown);
    const label = root.attributes.find((a) => a.name === "aria-label");
    expect(label?.value).toBe(shown);
  });

  test("the stub layout's own card passes, with its animation, gradient and reduced-motion rule", () => {
    const result = renderStubCard({ title: "Tallied", rows: [{ label: "TypeScript", value: "62%" }] });
    expect(rules(result)).toEqual([]);
  });

  test("the card that ships is the checked tree written out, and writing it again changes nothing", () => {
    const first = expectPassed(renderStubLayout({ title: "a & b", rows: [] }));
    expect(expectPassed(first)).toBe(first);
  });
});

describe("a crafted template (user CSS) can't get out of its style sheet", () => {
  test.each([
    ["closes the style element and opens a script", "</style><script>alert(1)</script><style>"],
    ["closes the style element with an entity", "&lt;/style&gt;"],
    ["opens a CDATA section", "<![CDATA[ x ]]>"],
  ])("refused when it %s", (_, css) => {
    const result = renderStubCard({ title: "t", rows: [], css }, OPTIONS);
    expect(result.ok).toBe(false);
  });

  test("a plain user rule passes", () => {
    expect(rules(renderStubCard({ title: "t", rows: [], css: ".row { fill: #0969da }" }, OPTIONS))).toEqual([]);
  });
});

/** Cases the check must refuse, from the card rules: [what, card, rule]. */
const REFUSED: [string, string, CardRule][] = [
  // Animations that target what they may not
  ["an animation of href", card('<set href="#t" attributeName="href" to="https://example.com"/>'), "animation-target"],
  ["an animation of style", card('<set href="#t" attributeName="style" to="fill:red"/>'), "animation-target"],
  ["an animation of an event handler", card('<set href="#t" attributeName="onclick" to="x"/>'), "animation-target"],
  ["an animation of xlink:href", card('<set attributeName="xlink:href" to="#t"/>', ` ${XLINK}`), "animation-target"],
  ["an animation with no target", card('<animate to="1"/>'), "animation-target"],
  ["animate on transform", card('<animate attributeName="transform" to="1"/>'), "animation-target"],
  // Animations started by the viewer
  ["a begin on click", card('<animate attributeName="opacity" to="0" begin="click"/>'), "animation-timing"],
  [
    "a begin on an element's event",
    card('<animate attributeName="opacity" to="0" begin="t.mouseover"/>'),
    "animation-timing",
  ],
  ["an end on an access key", card('<animate attributeName="opacity" to="0" end="accessKey(a)"/>'), "animation-timing"],
  [
    "a begin list with one event",
    card('<animate attributeName="opacity" to="0" begin="0s;t.focus+1s"/>'),
    "animation-timing",
  ],
  ["an animation started from :hover", card("<style>rect:hover { animation: spin 1s }</style>"), "css-selector"],
  ["a style on :focus", card("<style>rect:focus { fill: red }</style>"), "css-selector"],
  ["a style on :target", card("<style>#t:target { fill: red }</style>"), "css-selector"],
  ["a pseudo-element", card("<style>rect::before { fill: red }</style>"), "css-selector"],
  ["an attribute selector", card("<style>[href] { fill: red }</style>"), "css-selector"],
  ["a transition", card("<style>rect { transition: fill 1s }</style>"), "css-property"],
  // Functions and at-rules that load things
  [
    "image-set() with a plain string",
    card('<style>rect { fill: image-set("https://example.com/a.png" 1x) }</style>'),
    "css-function",
  ],
  ["@import", card('<style>@import "https://example.com/a.css";</style>'), "css-at-rule"],
  ["src() with a plain string", card('<style>rect { fill: src("https://example.com/a.png") }</style>'), "css-function"],
  [
    "image() with a plain string",
    card('<style>rect { fill: image("https://example.com/a.png") }</style>'),
    "css-function",
  ],
  ["cross-fade()", card('<style>rect { fill: cross-fade("a.png", "b.png") }</style>'), "css-function"],
  ["url( spelled with a CSS escape", card("<style>rect { fill: u\\72l(https://example.com/a) }</style>"), "css-url"],
  [
    "url( spelled with a hex escape and space",
    card("<style>rect { fill: \\75 rl(https://example.com/a) }</style>"),
    "css-url",
  ],
  ["URL spelled in capitals", card("<style>rect { fill: URL(https://example.com/a) }</style>"), "css-url"],
  ["a quoted url()", card('<style>rect { fill: url("https://example.com/a") }</style>'), "css-url"],
  ["an escaped property name", card("<style>rect { \\66 ill: url(https://example.com/a) }</style>"), "css-url"],
  // External URLs in animation values and keyframes
  [
    "an external url in values",
    card('<animate attributeName="fill" values="red;url(https://example.com/a)"/>'),
    "css-url",
  ],
  ["an external url in to", card('<set attributeName="fill" to="url(https://example.com/a#p)"/>'), "css-url"],
  [
    "an external url in from",
    card('<animate attributeName="stroke" from="url(//example.com/a)" to="red"/>'),
    "css-url",
  ],
  [
    "an external url in @keyframes",
    card("<style>@keyframes k { to { fill: url(https://example.com/a) } }</style>"),
    "css-url",
  ],
  // Fonts
  [
    "an @font-face source that's a web URL",
    card("<style>@font-face { font-family: x; src: url(https://example.com/f.woff2) }</style>"),
    "font-source",
  ],
  [
    "an @font-face source that's an image data URL",
    card('<style>@font-face { font-family: x; src: url("data:image/svg+xml;base64,PHN2Zz4=") }</style>'),
    "font-source",
  ],
  [
    "a user-supplied @font-face (a font data URL the build didn't embed)",
    card('<style>@font-face { font-family: x; src: url("data:font/woff2;base64,AAAA") }</style>'),
    "font-source",
  ],
  ["local() in @font-face", card("<style>@font-face { font-family: x; src: local(Arial) }</style>"), "css-function"],
  // Markup declarations
  [
    "an xml-stylesheet processing instruction",
    `<?xml-stylesheet href="https://example.com/a.css"?>${card("")}`,
    "xml-processing-instruction",
  ],
  ["an XML declaration", `<?xml version="1.0"?>${card("")}`, "xml-processing-instruction"],
  ["a processing instruction inside", card('<?xml-stylesheet href="a.css"?>'), "xml-processing-instruction"],
  ["a DOCTYPE declaring an entity", `<!DOCTYPE svg [<!ENTITY x "<script/>">]>${card("&x;")}`, "xml-doctype"],
  ["an entity that isn't predefined", card("<text>&nbsp;</text>"), "xml-entity"],
  ["a character reference to NUL", card("<text>&#0;</text>"), "xml-character"],
  ["a raw control character", card("<text>\u0001</text>"), "xml-character"],
  // Namespaces
  ["an allowed name in a foreign namespace", card('<x:rect xmlns:x="http://example.com/ns"/>'), "namespace"],
  ["the SVG namespace under a renamed prefix", `<s:svg xmlns:s="http://www.w3.org/2000/svg"/>`, "namespace"],
  ["a second prefix bound to SVG", card("", ' xmlns:s="http://www.w3.org/2000/svg"'), "namespace"],
  ["a root in the XHTML namespace", '<svg xmlns="http://www.w3.org/1999/xhtml"><rect/></svg>', "namespace"],
  ["a root with no namespace", "<svg><rect/></svg>", "namespace"],
  ["a default namespace redeclared inside", card('<g xmlns="http://www.w3.org/1999/xhtml"><script/></g>'), "namespace"],
  ["the xlink prefix bound elsewhere", card("", ' xmlns:xlink="http://example.com/ns"'), "namespace"],
  ["an xlink attribute with no declaration", card('<use xlink:href="#t"/>'), "namespace"],
  ["an xml: attribute", card('<text xml:space="preserve">a</text>'), "xml-attribute"],
  ["an xml:base attribute", card("", ' xml:base="https://example.com/"'), "xml-attribute"],
  // Comments and other ambiguous input
  ["a comment before the root", `<!-- x -->${card("")}`, "xml-comment"],
  ["a comment inside", card("<!-- x -->"), "xml-comment"],
  ["a comment after the root", `${card("")}<!-- x -->`, "xml-comment"],
  ["a CDATA section", card("<style><![CDATA[rect{fill:red}]]></style>"), "xml-cdata"],
  ["a comment in a style sheet", card("<style>rect { /* x */ fill: red }</style>"), "css-comment"],
  ["an HTML comment in a style sheet", card("<style>&lt;!-- rect { fill: red } --&gt;</style>"), "css-comment"],
  ["an unterminated string in CSS", card("<style>@font-face { font-family: 'x }</style>"), "css-syntax"],
  ["unbalanced braces", card("<style>rect { fill: red</style>"), "css-syntax"],
  // Outside or non-font data URLs in presentation attributes and inline styles
  ...["fill", "stroke", "filter", "mask", "clip-path", "marker-start", "marker-mid", "marker-end"].flatMap(
    (name): [string, string, CardRule][] => [
      [`an outside URL in ${name}`, card(`<path d="M0 0" ${name}="url(https://example.com/a#x)"/>`), "css-url"],
      [`a data URL in ${name}`, card(`<path d="M0 0" ${name}="url(data:image/svg+xml;base64,PHN2Zz4=)"/>`), "css-url"],
      [
        `an outside URL in a style attribute's ${name}`,
        card(`<path d="M0 0" style="${name}: url(https://example.com/a)"/>`),
        "css-url",
      ],
      [`a font data URL in ${name}`, card(`<path d="M0 0" ${name}="url(${FONT})"/>`), "css-url"],
    ],
  ),
  // Elements that point at other documents or link out
  ["<use> pointing at another document", card('<use href="https://example.com/a.svg#x"/>'), "reference"],
  ["<use> pointing at a relative file", card('<use href="a.svg#x"/>'), "reference"],
  ["<use> with xlink:href to another document", card('<use xlink:href="a.svg#x"/>', ` ${XLINK}`), "reference"],
  ["<use> pointing at an id that doesn't exist", card('<use href="#nope"/>'), "reference"],
  ["<image>", card('<image href="https://example.com/a.png"/>'), "element"],
  ["<feImage>", card('<filter id="f"><feImage href="https://example.com/a.png"/></filter>'), "element"],
  ["<a>", card('<a href="https://example.com"><text>x</text></a>'), "element"],
  ["<script>", card("<script>alert(1)</script>"), "element"],
  ["<foreignObject>", card("<foreignObject><div/></foreignObject>"), "element"],
  ["<animateMotion>", card('<animateMotion path="M0 0"/>'), "element"],
  ["an href on <rect>", card('<rect href="#t"/>'), "attribute"],
  // Custom properties, var() and attr()
  [
    "a custom property carrying a URL",
    card("<style>rect { --x: url(https://example.com/a); fill: var(--x) }</style>"),
    "css-property",
  ],
  ["var() carrying a value into fill", card("<style>rect { fill: var(--x) }</style>"), "css-function"],
  [
    "var() with a URL fallback",
    card("<style>rect { fill: var(--x, url(https://example.com/a)) }</style>"),
    "css-function",
  ],
  ["attr() carrying a URL", card("<style>rect { fill: attr(data-x url) }</style>"), "css-function"],
  ["env()", card("<style>rect { fill: env(x) }</style>"), "css-function"],
  ["a custom property in a style attribute", card('<rect style="--x: hover"/>'), "css-property"],
  ["var() in a presentation attribute", card('<rect fill="var(--x)"/>'), "css-function"],
  // Event handlers and other attributes
  ["onload on the root", card("", ' onload="alert(1)"'), "attribute"],
  ["onclick on a shape", card('<rect onclick="alert(1)"/>'), "attribute"],
  ["onbegin on an animation", card('<animate attributeName="opacity" to="0" onbegin="alert(1)"/>'), "attribute"],
  ["an unknown attribute", card('<rect data-x="1"/>'), "attribute"],
  ["a style element with a media attribute", card('<style media="print">rect { fill: red }</style>'), "attribute"],
  ["a number attribute holding a URL", card('<rect width="url(https://example.com)"/>'), "attribute-value"],
  ["a class holding markup", card('<rect class="a&quot;b"/>'), "attribute-value"],
  ["an id with a space", card('<rect id="a b"/>'), "attribute-value"],
  ["a duplicate id", card('<rect id="t"/>'), "duplicate-id"],
  ["!important", card("<style>rect { fill: red !important }</style>"), "css-value"],
  ["an unknown property", card("<style>rect { behavior: url(#t) }</style>"), "css-property"],
  ["@namespace", card('<style>@namespace x "http://example.com";</style>'), "css-at-rule"],
  ["@supports", card("<style>@supports (fill: red) { rect { fill: red } }</style>"), "css-at-rule"],
  ["@media on hover", card("<style>@media (hover: hover) { rect { fill: red } }</style>"), "css-at-rule"],
  ["@media print", card("<style>@media print { rect { fill: red } }</style>"), "css-at-rule"],
  [
    "@font-face inside @media",
    card(`<style>@media (prefers-color-scheme: dark) { @font-face { src: url("${FONT}") } }</style>`),
    "css-at-rule",
  ],
  // Text where it doesn't belong, and the wrong root
  ["text directly in a group", card("<g>hello</g>"), "text-outside-text"],
  ["a root that isn't svg", '<g xmlns="http://www.w3.org/2000/svg"/>', "element"],
];

describe("the card check refuses what a card may not hold", () => {
  test.each(REFUSED)("%s", (_, svg, rule) => {
    expectRefused(svg, rule);
  });

  test("an oversized card", () => {
    expectRefused(card(`<text>${"x".repeat(MAX_CARD_BYTES)}</text>`), "size");
  });

  test("too many elements", () => {
    expectRefused(card("<g/>".repeat(MAX_ELEMENTS)), "element-count");
  });

  test("an oversized embedded font", () => {
    const big = `data:font/woff2;base64,${"A".repeat(400_000)}`;
    expectRefused(card(`<style>@font-face { font-family: x; src: url("${big}") }</style>`), "font-source", {
      embeddedFonts: [big],
    });
  });

  test("a violation names the rule and the line, never the text", () => {
    const result = checkCard(card('\n<rect onclick="private-repo-name"/>'));
    expect(result).toEqual({ ok: false, violations: [{ rule: "attribute", line: 2 }] });
  });
});

describe("what a card may hold passes", () => {
  test.each([
    [
      "a load-time SMIL animation",
      card('<animate href="#t" attributeName="opacity" from="0" to="1" dur="0.4s" fill="freeze"/>'),
    ],
    [
      "an animation started by another one",
      card(
        '<animate id="a" attributeName="opacity" to="0" dur="1s"/><animate attributeName="x" to="5" begin="a.end+0.5s"/>',
      ),
    ],
    [
      "a transform animation",
      card(
        '<animateTransform attributeName="transform" type="rotate" values="0 5 5;360 5 5" dur="2s" repeatCount="indefinite"/>',
      ),
    ],
    [
      "a fill animation through a gradient",
      card(
        '<linearGradient id="g"><stop offset="0" stop-color="#fff"/></linearGradient><set attributeName="fill" to="url(#g)" begin="1s"/>',
      ),
    ],
    [
      "an embedded font",
      card(`<style>@font-face { font-family: "Tallied Sans"; src: url("${FONT}") format("woff2") }</style>`),
    ],
    ["an unquoted embedded font", card(`<style>@font-face { font-family: x; src: url(${FONT}) }</style>`)],
    [
      "keyframes with reduced motion",
      card(
        "<style>@keyframes k { from, 50% { opacity: 0 } to { opacity: 1 } } rect { animation: k 1s cubic-bezier(0.2, 0, 0, 1) both } @media (prefers-reduced-motion: reduce) and (prefers-color-scheme: dark) { rect { animation: none } }</style>",
      ),
    ],
    [
      "structural selectors",
      card("<style>svg > rect:first-child, g rect:nth-child(2n+1), .a.b, #t { fill: rgb(0 0 0 / 50%) }</style>"),
    ],
    [
      "a filter",
      card(
        '<filter id="f"><feGaussianBlur in="SourceGraphic" stdDeviation="2"/></filter><g filter="url(#f)" transform="translate(1, 2) rotate(45)"/>',
      ),
    ],
    ["xlink:href, declared", card('<use xlink:href="#t"/>', ` ${XLINK}`)],
    ["text with every escaped character", card("<text>&lt;&gt;&amp;&quot;&apos;&#x1F600;&#169;</text>")],
  ])("%s", (_, svg) => {
    expectPassed(svg);
  });
});
